// Windows counterpart to DogSCApp/Capture. Optional hint IDs only. Target selection
// is performed by the UI; this child stops if the control pipe goes away.
#include <windows.h>
#include <dwmapi.h>
#include <d3d11.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <icodecapi.h>
#include <codecapi.h>
#pragma comment(lib, "strmiids.lib")
#pragma comment(lib, "oleaut32.lib")
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
#include <iostream>
#include <chrono>
#include <atomic>
#include <thread>
#include <iomanip>
#include "audio.h"
#include "prores.h"
#include "recording-bounds.h"
#ifdef DOGSC_VISUAL_FIXTURE
#include "../tests/visual-fixture.h"
#endif
static const char* phase="initialize";
using namespace winrt;
using namespace winrt::Windows::Graphics::Capture;
using namespace winrt::Windows::Graphics::DirectX;
using namespace winrt::Windows::Graphics::DirectX::Direct3D11;
using Clock=std::chrono::steady_clock;
using namespace std::chrono_literals;
static std::atomic<bool> stopping=false, paused=false, muted=false, sourceLost=false;
static std::atomic<int> marks=0;
static double seconds(Clock::duration d) {return std::chrono::duration<double>(d).count();}

struct Movie {
    com_ptr<IMFSinkWriter> sink;
    com_ptr<IMFMediaSink> fragments;
    com_ptr<IMFByteStream> file;
    com_ptr<ICodecAPI> encoder;
    bool requestIDR=false;
    UINT32 targetRate=0;
    DWORD stream=0;
    bool set(const GUID& property,UINT32 n) const {
        if(!encoder)return false;
        VARIANT v{};v.vt=VT_UI4;v.ulVal=n;
        return encoder->SetValue(&property,&v)==S_OK;
    }
    int read(const GUID& key) const {
        VARIANT v{};int result=-1;
        if(encoder&&SUCCEEDED(encoder->GetValue(&key,&v))&&v.vt==VT_UI4)result=int(v.ulVal);
        VariantClear(&v);
        return result;
    }
    void configureAVC(IMFMediaType* input){
        // Request these when the MFT negotiates its input. Some drivers
        // lock their rate-control mode as soon as streaming starts.
        com_ptr<IMFAttributes> attrs;
        check_hresult(MFCreateAttributes(attrs.put(),4));
        check_hresult(attrs->SetUINT32(CODECAPI_AVEncCommonRateControlMode,eAVEncCommonRateControlMode_UnconstrainedVBR));
        check_hresult(attrs->SetUINT32(CODECAPI_AVEncCommonMeanBitRate,targetRate));
        check_hresult(attrs->SetUINT32(CODECAPI_AVEncMPVGOPSize,fps));
        check_hresult(attrs->SetUINT32(CODECAPI_AVEncMPVDefaultBPictureCount,0));
        if(FAILED(sink->SetInputMediaType(stream,input,attrs.get())))
            check_hresult(sink->SetInputMediaType(stream,input,nullptr));
        if(FAILED(sink->GetServiceForStream(stream,GUID_NULL,__uuidof(ICodecAPI),encoder.put_void()))){
            if(auto ex=sink.try_as<IMFSinkWriterEx>()){
                for(DWORD index=0;index<16&&!encoder;++index){
                    GUID category{};com_ptr<IMFTransform> stage;
                    if(FAILED(ex->GetTransformForStream(stream,index,&category,stage.put())))break;
                    if(stage&&category==MFT_CATEGORY_VIDEO_ENCODER)encoder=stage.try_as<ICodecAPI>();
                }
            }
        }
        if(encoder){
            if(!set(CODECAPI_AVEncCommonRateControlMode,eAVEncCommonRateControlMode_UnconstrainedVBR)
               &&read(CODECAPI_AVEncCommonRateControlMode)!=eAVEncCommonRateControlMode_UnconstrainedVBR){
                if(!set(CODECAPI_AVEncCommonRateControlMode,eAVEncCommonRateControlMode_PeakConstrainedVBR))
                    set(CODECAPI_AVEncCommonRateControlMode,eAVEncCommonRateControlMode_Quality);
                else set(CODECAPI_AVEncCommonMaxBitRate,std::min(135000000u,targetRate+targetRate/2));
            }
            set(CODECAPI_AVEncCommonMeanBitRate,targetRate);
            set(CODECAPI_AVEncMPVDefaultBPictureCount,0);
            set(CODECAPI_AVEncMPVGOPSize,fps);
            requestIDR=encoder->IsSupported(&CODECAPI_AVEncVideoForceKeyFrame)==S_OK;
        }
        std::cout<<"avc "<<read(CODECAPI_AVEncMPVGOPSize)<<" "<<read(CODECAPI_AVEncCommonRateControlMode)
                 <<" "<<read(CODECAPI_AVEncCommonMeanBitRate)<<" "<<requestIDR<<" "<<targetRate<<std::endl;
    }
    int width, height, fps;
    uint64_t count=0;
    void open(int w,int h,int f,bool hevc,int quality,bool compact,bool software) {
        width=w; height=h; fps=f;
        com_ptr<IMFAttributes> opt;
        check_hresult(MFCreateAttributes(opt.put(),2));
        check_hresult(opt->SetUINT32(MF_READWRITE_ENABLE_HARDWARE_TRANSFORMS,software&&!hevc?FALSE:TRUE));

        auto media=[&](GUID subtype){
            com_ptr<IMFMediaType> m;
            check_hresult(MFCreateMediaType(m.put()));
            check_hresult(m->SetGUID(MF_MT_MAJOR_TYPE,MFMediaType_Video));
            check_hresult(m->SetGUID(MF_MT_SUBTYPE,subtype));
            check_hresult(m->SetUINT32(MF_MT_INTERLACE_MODE,MFVideoInterlace_Progressive));
            check_hresult(MFSetAttributeSize(m.get(),MF_MT_FRAME_SIZE,w,h));
            check_hresult(MFSetAttributeRatio(m.get(),MF_MT_FRAME_RATE,f,1));
            check_hresult(MFSetAttributeRatio(m.get(),MF_MT_PIXEL_ASPECT_RATIO,1,1));
            return m;
        };
        auto out=media(hevc?MFVideoFormat_HEVC:MFVideoFormat_H264);
        targetRate=UINT32(std::clamp(w*double(h)*f*(hevc?.16:.25)*(quality==0?.65:quality==2?1.5:1.)*(compact?.65:1.),1800000.,110000000.));
        check_hresult(out->SetUINT32(MF_MT_AVG_BITRATE,targetRate));
        // fMP4 leaves completed fragments decodable after an interrupted session.
        if(hevc) {
            check_hresult(MFCreateSinkWriterFromURL(L"screen.mp4",nullptr,opt.get(),sink.put()));
            check_hresult(sink->AddStream(out.get(),&stream));
        } else {
        check_hresult(MFCreateFile(MF_ACCESSMODE_WRITE, MF_OPENMODE_FAIL_IF_EXIST,
            MF_FILEFLAGS_NONE, L"screen.mp4", file.put()));
        check_hresult(MFCreateFMPEG4MediaSink(file.get(),out.get(),nullptr,fragments.put()));
        if(auto props=fragments.try_as<IMFAttributes>()){
            props->SetUINT64(MF_MPEG4SINK_MIN_FRAGMENT_DURATION,10000000);
            props->SetUINT32(MF_MPEG4SINK_MAX_CODED_SEQUENCES_PER_FRAGMENT,1);
        }
        check_hresult(MFCreateSinkWriterFromMediaSink(fragments.get(),opt.get(),sink.put()));
        }
        auto in=media(MFVideoFormat_NV12);
        check_hresult(in->SetUINT32(MF_MT_DEFAULT_STRIDE,w));
        if(hevc)check_hresult(sink->SetInputMediaType(stream,in.get(),nullptr));
        else configureAVC(in.get());
        check_hresult(sink->BeginWriting());
    }
    void write(const std::vector<BYTE>& pixels,IMFMediaBuffer* converted) {
        com_ptr<IMFMediaBuffer> buf;
        if(converted)buf.copy_from(converted);
        else {
        check_hresult(MFCreateMemoryBuffer((DWORD)pixels.size(),buf.put()));
        BYTE* dst; check_hresult(buf->Lock(&dst,nullptr,nullptr));
        memcpy(dst,pixels.data(),pixels.size());
        check_hresult(buf->Unlock()); check_hresult(buf->SetCurrentLength((DWORD)pixels.size()));
        }
        com_ptr<IMFSample> s; check_hresult(MFCreateSample(s.put()));
        check_hresult(s->AddBuffer(buf.get()));
        auto pts=count*10000000/fps;
        check_hresult(s->SetSampleTime(pts));
        check_hresult(s->SetSampleDuration((count+1)*10000000/fps-pts));
        // Do not label a raw sample as an IDR. Only the encoder can create
        // one. Request a refresh in addition to the negotiated GOP.
        if(requestIDR&&count&&count%fps==0&&!set(CODECAPI_AVEncVideoForceKeyFrame,1))requestIDR=false;
        check_hresult(sink->WriteSample(stream,s.get())); ++count;
    }
};

// Use the GPU video processor to crop and convert BGRA to NV12 before readback.
struct Converter {
    com_ptr<ID3D11Device> device;
    com_ptr<ID3D11DeviceContext> context;
    com_ptr<ID3D11VideoDevice> video;
    com_ptr<ID3D11VideoContext> commands;
    com_ptr<ID3D11VideoProcessorEnumerator> caps;
    com_ptr<ID3D11VideoProcessor> processor;
    com_ptr<ID3D11Texture2D> source, yuv, staging;
    com_ptr<ID3D11VideoProcessorInputView> in;
    com_ptr<ID3D11VideoProcessorOutputView> out;
    IDirect3DDevice create() {
        check_hresult(D3D11CreateDevice(nullptr,D3D_DRIVER_TYPE_HARDWARE,nullptr,
            D3D11_CREATE_DEVICE_BGRA_SUPPORT|D3D11_CREATE_DEVICE_VIDEO_SUPPORT,nullptr,0,
            D3D11_SDK_VERSION,device.put(),nullptr,context.put()));
        auto dxgi=device.as<IDXGIDevice>();
        com_ptr<::IInspectable> inspect;
        check_hresult(CreateDirect3D11DeviceFromDXGIDevice(dxgi.get(),inspect.put()));
        return inspect.as<IDirect3DDevice>();
    }
    RECT viewport{};
    int inputW=0,inputH=0;
    void open(int w,int h,int fps,int sw,int sh) {
        in=nullptr;out=nullptr;source=nullptr;yuv=nullptr;staging=nullptr;processor=nullptr;caps=nullptr;
        inputW=sw;inputH=sh;
        const double ratio=std::min(w/double(sw),h/double(sh));
        int fw=std::max(2,int(std::round(sw*ratio))&~1),fh=std::max(2,int(std::round(sh*ratio))&~1);
        viewport={(w-fw)/2,(h-fh)/2,(w+fw)/2,(h+fh)/2};
        video=device.as<ID3D11VideoDevice>(); commands=context.as<ID3D11VideoContext>();
        D3D11_VIDEO_PROCESSOR_CONTENT_DESC d={};
        d.InputFrameFormat=D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE;
        d.InputWidth=sw; d.InputHeight=sh;d.OutputWidth=w;d.OutputHeight=h;
        d.InputFrameRate=d.OutputFrameRate={(UINT)fps,1};
        d.Usage=D3D11_VIDEO_USAGE_PLAYBACK_NORMAL;
        check_hresult(video->CreateVideoProcessorEnumerator(&d,caps.put()));
        check_hresult(video->CreateVideoProcessor(caps.get(),0,processor.put()));
        D3D11_TEXTURE2D_DESC tex={};
        tex.Width=sw; tex.Height=sh; tex.MipLevels=tex.ArraySize=tex.SampleDesc.Count=1;
        tex.Format=DXGI_FORMAT_B8G8R8A8_UNORM; tex.BindFlags=D3D11_BIND_RENDER_TARGET;
        check_hresult(device->CreateTexture2D(&tex,nullptr,source.put()));
        tex.Width=w;tex.Height=h;tex.Format=DXGI_FORMAT_NV12;
        check_hresult(device->CreateTexture2D(&tex,nullptr,yuv.put()));
        tex.BindFlags=0; tex.Usage=D3D11_USAGE_STAGING; tex.CPUAccessFlags=D3D11_CPU_ACCESS_READ;
        check_hresult(device->CreateTexture2D(&tex,nullptr,staging.put()));
        D3D11_VIDEO_PROCESSOR_INPUT_VIEW_DESC iv={}; iv.ViewDimension=D3D11_VPIV_DIMENSION_TEXTURE2D;
        D3D11_VIDEO_PROCESSOR_OUTPUT_VIEW_DESC ov={}; ov.ViewDimension=D3D11_VPOV_DIMENSION_TEXTURE2D;
        check_hresult(video->CreateVideoProcessorInputView(source.get(),caps.get(),&iv,in.put()));
        check_hresult(video->CreateVideoProcessorOutputView(yuv.get(),caps.get(),&ov,out.put()));
        commands->VideoProcessorSetStreamDestRect(processor.get(),0,TRUE,&viewport);
        D3D11_VIDEO_COLOR black{};black.RGBA.A=1.f;
        commands->VideoProcessorSetOutputBackgroundColor(processor.get(),FALSE,&black);
        commands->VideoProcessorSetStreamAutoProcessingMode(processor.get(),0,FALSE);
        commands->VideoProcessorSetStreamFrameFormat(processor.get(),0,D3D11_VIDEO_FRAME_FORMAT_PROGRESSIVE);
    }
    void convert(Direct3D11CaptureFrame const& frame,int x,int y,int w,int h,std::vector<BYTE>& pixels,com_ptr<IMFMediaBuffer>& converted) {
        auto surf=frame.Surface().as<::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>();
        com_ptr<ID3D11Texture2D> captured;
        check_hresult(surf->GetInterface(__uuidof(ID3D11Texture2D),captured.put_void()));
        D3D11_BOX box={(UINT)x,(UINT)y,0,(UINT)(x+inputW),(UINT)(y+inputH),1};
        auto sz=frame.ContentSize(); box.right=std::min(box.right,(UINT)sz.Width); box.bottom=std::min(box.bottom,(UINT)sz.Height); if(sz.Width<inputW||sz.Height<inputH){com_ptr<ID3D11RenderTargetView> view; check_hresult(device->CreateRenderTargetView(source.get(),nullptr,view.put())); float black[4]={0,0,0,1}; context->ClearRenderTargetView(view.get(),black);} context->CopySubresourceRegion(source.get(),0,0,0,0,captured.get(),0,&box);
        D3D11_VIDEO_PROCESSOR_STREAM s={}; s.Enable=TRUE; s.pInputSurface=in.get();
        check_hresult(commands->VideoProcessorBlt(processor.get(),out.get(),0,1,&s));
        context->CopyResource(staging.get(),yuv.get());
        // Read NV12 directly into Media Foundation storage. Only ProRes
        // also needs an independently addressable CPU frame for FFmpeg.
        com_ptr<IMFMediaBuffer> next;
        BYTE* bytes=pixels.empty()?nullptr:pixels.data();
        const DWORD length=DWORD(w*h*3/2);
        if(!bytes){
            check_hresult(MFCreateMemoryBuffer(length,next.put()));
            check_hresult(next->Lock(&bytes,nullptr,nullptr));
        }
        D3D11_MAPPED_SUBRESOURCE mapped={};
        const auto hr=context->Map(staging.get(),0,D3D11_MAP_READ,0,&mapped);
        if(FAILED(hr)){if(next)next->Unlock();check_hresult(hr);}
        if(mapped.RowPitch==UINT(w))memcpy(bytes,mapped.pData,length);
        else for(int i=0;i<h*3/2;i++)memcpy(bytes+i*w,(BYTE*)mapped.pData+i*mapped.RowPitch,w);
        context->Unmap(staging.get(),0);
        if(next){check_hresult(next->Unlock());check_hresult(next->SetCurrentLength(length));}
        converted=std::move(next);
    }
};

static int run(int argc,wchar_t** argv) {
    if(argc==2 && !wcscmp(argv[1],L"--devices")){init_apartment(apartment_type::multi_threaded);return availableDevices();}
    if(argc<12)return 2;
    HWND toolbar=argc>14?(HWND)(uintptr_t)_wcstoui64(argv[14],nullptr,10):nullptr;
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    if(argc>18 && _wcstoui64(argv[18],nullptr,10)){
        phase="desktop";
        auto backdrop=(HWND)(uintptr_t)_wcstoui64(argv[18],nullptr,10);
        DWORD owner=0,peer=0;
        if(!toolbar || !GetWindowThreadProcessId(toolbar,&owner) ||
           !GetWindowThreadProcessId(backdrop,&peer) || owner!=peer || !owner)
            throw hresult_error(E_INVALIDARG,L"Privacy cover unavailable");
        HWND desktop=nullptr;
        EnumWindows([](HWND w,LPARAM param)->BOOL{
            if(!FindWindowExW(w,nullptr,L"ShellDLL_DefView",nullptr))return TRUE;
            *reinterpret_cast<HWND*>(param)=w;return FALSE;
        },reinterpret_cast<LPARAM>(&desktop));
        if(!desktop)throw hresult_error(E_FAIL,L"Desktop unavailable");
        auto above=GetWindow(desktop,GW_HWNDPREV);
        if(above==backdrop)above=GetWindow(backdrop,GW_HWNDPREV);
        if(!above||above==backdrop)throw hresult_error(E_FAIL,L"Desktop cover placement unavailable");
        if(!IsWindow(backdrop)||!SetWindowPos(backdrop,above,0,0,0,0,SWP_NOSIZE|SWP_NOMOVE|SWP_NOACTIVATE|SWP_NOOWNERZORDER|SWP_SHOWWINDOW))
            throw hresult_error(E_FAIL,L"Cannot position desktop cover");
    }
    // Display affinity takes effect at the next DWM composition. Wait for
    // the committed control-bar and desktop-cover states before frame zero.
    if(toolbar){phase="desktop";check_hresult(DwmFlush());}
    init_apartment(apartment_type::multi_threaded);
    check_hresult(MFStartup(MF_VERSION));
    if(!GraphicsCaptureSession::IsSupported())throw hresult_error(E_NOTIMPL,L"Windows Graphics Capture unavailable");
    auto arg=[&](int i){return _wtoi(argv[i]);};
    HWND window=(HWND)(uintptr_t)_wcstoui64(argv[1],nullptr,10);
    POINT anchor={arg(2),arg(3)};
    int x=arg(4),y=arg(5),w=arg(6),h=arg(7),fps=(arg(8)==60?60:30);
    phase="source";
#ifdef DOGSC_VISUAL_FIXTURE
    if(window||arg(9)||arg(10)||toolbar||argc>18)return 2;
    CaptureFixture fixture;
    const std::wstring scenario=argc>12?argv[12]:L"";
    const bool windowSource=scenario==L"resize";
    auto item=fixture.make(arg(11)>0,scenario);
#else
    const bool windowSource=window!=nullptr;
    auto factory=get_activation_factory<GraphicsCaptureItem,IGraphicsCaptureItemInterop>();
    GraphicsCaptureItem item{nullptr};
    if(window&&!IsWindow(window))throw hresult_error(E_HANDLE,L"Selected window is closed");
    if(window) check_hresult(factory->CreateForWindow(window,guid_of<GraphicsCaptureItem>(),put_abi(item)));
    else {
        auto mon=MonitorFromPoint(anchor,MONITOR_DEFAULTTONULL);
        if(!mon)throw hresult_error(E_INVALIDARG,L"Display unavailable");
        MONITORINFO info={sizeof info};
        if(!GetMonitorInfoW(mon,&info))throw hresult_error(E_INVALIDARG,L"Monitor unavailable");
        if(argc>20&&arg(20)){
            auto r=monitorContent(info.rcMonitor,info.rcWork,true);
            if(r.width<64||r.height<64)throw hresult_error(E_INVALIDARG,L"Work area unavailable");
            x=r.x;y=r.y;w=r.width;h=r.height;
        }
        anchor={info.rcMonitor.left,info.rcMonitor.top};
        check_hresult(factory->CreateForMonitor(mon,guid_of<GraphicsCaptureItem>(),put_abi(item)));
    }
#endif
    phase="bounds";
#ifdef DOGSC_VISUAL_FIXTURE
    const bool software=argc>13&&!wcscmp(argv[13],L"software");
#else
    const bool software=argc>21&&arg(21)==1;
#endif
    const bool fixedRegion=w>0||h>0;
    auto size=item.Size();
    w=(w?w:size.Width)&~1; h=(h?h:size.Height)&~1;
    if(x<0||y<0||w<64||h<64||w>8192||h>8192||x+w>size.Width||y+h>size.Height)
        throw hresult_error(E_INVALIDARG,L"Capture bounds");
    phase="D3D11";
    Converter gpu; auto device=gpu.create();
    phase="pool";
    auto pool=Direct3D11CaptureFramePool::CreateFreeThreaded(device,DirectXPixelFormat::B8G8R8A8UIntNormalized,3,size);
    phase="session";
    auto session=pool.CreateCaptureSession(item);
    phase="cursor";
#ifndef DOGSC_VISUAL_FIXTURE
    session.IsCursorCaptureEnabled(false);
#endif
    item.Closed([](auto&&,auto&&){sourceLost=true;stopping=true;});
    Movie movie;
    ProResWriter master;
    Stem system,mic;
    phase="system-audio";
    if(arg(9)==2)system.application(window);
    else if(arg(9))system.open(false,argc>12?argv[12]:nullptr);
    phase="microphone";
    if(arg(10))mic.open(true,argc>13?argv[13]:nullptr);
    std::vector<BYTE> pixels;
    com_ptr<IMFMediaBuffer> converted;
    std::ofstream events("events.csv"); events<<std::setprecision(9);
    phase="start";
    session.StartCapture();
    phase="frames";
    std::thread([](){
        for(int c;(c=getchar())!=EOF;){
            if(c=='q')break;
            if(c=='s')muted=true;
            if(c=='u')muted=false;
            if(c=='p')paused=true;
            if(c=='r')paused=false;
            if(c=='m'&&!paused.load())++marks;
        }
        stopping=true;
    }).detach();
    timeBeginPeriod(1);
    auto last=Clock::now(),begin=last;
    bool ready=false,wasPaused=false;
    PointerClock pointer;
    const bool showHints=argc>19 && arg(19)==1;
    // The stream stores presentation IDs only. No raw input, keyboard hooks,
    // character data or clipboard access. A moving editing caret is a typing cue.
    POINT lastCaret{}; HWND lastOwner=nullptr; int lastCommand=0;
    double lastActivity=-1;
    double t=0,nextPoll=0,nextFlush=1;
    int64_t resumeTicks=0;
    while(!stopping) {
        auto now=Clock::now();
        const bool pause=paused.load();
        if(ready&&!pause&&!wasPaused)t+=seconds(now-last);
        if(ready&&pause!=wasPaused)std::cout<<"sync "<<std::setprecision(10)<<t<<" "<<int(pause)<<std::endl;
        const bool resuming=wasPaused&&!pause;
        if(resuming){
            LARGE_INTEGER ticks,hz;
            QueryPerformanceCounter(&ticks);QueryPerformanceFrequency(&hz);
            resumeTicks=static_cast<int64_t>(ticks.QuadPart*(10000000.0/hz.QuadPart));
        }
        last=now;wasPaused=pause;
        const bool skip=paused.load()||pause||!ready||resuming;
        try{system.pull(t,skip);mic.pull(t,skip,muted.load());}
        catch(const winrt::hresult_error&){
            if(!ready)throw;
            std::cout<<"audioLost"<<std::endl;
            break;
        }
        bool minimized=false;
        if(window) {
            minimized=IsIconic(window);
            RECT r={};
            if(!IsWindow(window)){sourceLost=true;break;}
            if(SUCCEEDED(DwmGetWindowAttribute(window,DWMWA_EXTENDED_FRAME_BOUNDS,&r,sizeof r)))anchor={r.left,r.top};
        }
#ifdef DOGSC_VISUAL_FIXTURE
        fixture.update(seconds(now-begin),pause);
        minimized=fixture.minimized;
        // Composition visuals have a fixed Size in a WGC item. Bind the next
        // real visual size so the normal frame-pool resize branch sees the
        // same ContentSize change as a resized Win32 window.
        if(fixture.rebind){
            fixture.rebind=false;
            phase="change test surface";
            session.Close();pool.Close();
            item=GraphicsCaptureItem::CreateFromVisual(fixture.root);
            pool=Direct3D11CaptureFramePool::CreateFreeThreaded(device,DirectXPixelFormat::B8G8R8A8UIntNormalized,3,item.Size());
            std::cout<<"visualSize "<<item.Size().Width<<" "<<item.Size().Height<<std::endl;
            session=pool.CreateCaptureSession(item);
            session.StartCapture();
        }
#endif
        auto frame=pool.TryGetNextFrame();
        // WGC may return a queued frame from before the resume. Keep the
        // last accepted frame until the first post-resume timestamp arrives.
        if(frame&&resumeTicks&&frame.SystemRelativeTime().count()<resumeTicks){frame.Close();frame=nullptr;}
        if(frame && !pause&&!minimized) {
            resumeTicks=0;
            auto s=frame.ContentSize();
            if(s.Width!=size.Width||s.Height!=size.Height) {
                if(s.Width<2||s.Height<2||s.Width>8192||s.Height>8192){
                    if(!ready&&seconds(now-begin)>10)break;
                    Sleep(4);continue;
                }
                if(!windowSource||(fixedRegion&&(x+w>s.Width||y+h>s.Height))){
                    std::cout<<"resize"<<std::endl;break;
                }
                phase="resize";
                frame.Close();size=s;
                std::cout<<"sourceSize "<<size.Width<<" "<<size.Height<<std::endl;
                pool.Recreate(device,DirectXPixelFormat::B8G8R8A8UIntNormalized,3,size);
                if(ready&&!fixedRegion)gpu.open(w,h,fps,size.Width&~1,size.Height&~1);
                continue;
            }
            if(!ready) {
                if(windowSource&&!fixedRegion){ w=size.Width&~1; h=size.Height&~1; }
                if(w<64||h<64||w>8192||h>8192) throw hresult_error(E_BOUNDS,L"Window too small or too large");
                phase="video-processor";
                gpu.open(w,h,fps,w,h);
                phase=arg(11)>0?"HEVC":"H264";
                movie.open(w,h,fps,arg(11)>0,argc>15?arg(15):1,argc>16&&arg(16)>0,software);
                if(argc>17)master.start(argv[17],w,h,fps);
                if(argc>17&&*argv[17])pixels.resize(w*h*3/2);
            }
            phase="convert";
            gpu.convert(frame,x,y,w,h,pixels,converted);
            if(!ready) {
                ready=true; last=Clock::now();
                std::cout<<"ready "<<w<<" "<<h<<"\n"<<std::flush;
            }
        }
        if(!ready&&seconds(now-begin)>10)throw hresult_error(E_FAIL,L"Capture timed out");
        if(!ready||pause){lastOwner=nullptr;lastCommand=0;Sleep(4);continue;}
        if(t>=nextPoll) {
#ifndef DOGSC_VISUAL_FIXTURE
            POINT p; GetCursorPos(&p);
            p.x-=anchor.x+x; p.y-=anchor.y+y;
            bool a=(GetAsyncKeyState(VK_LBUTTON)&0x8000)!=0,b=(GetAsyncKeyState(VK_RBUTTON)&0x8000)!=0;
            auto under=GetAncestor(WindowFromPoint({p.x+anchor.x+x,p.y+anchor.y+y}),GA_ROOT);
            const bool blocked=minimized||(window&&under!=window)||(toolbar&&under==toolbar);
            const auto &r=gpu.viewport;
            pointer.sample(events,t,p.x,p.y,gpu.inputW,gpu.inputH,w,h,r.left,r.top,r.right,r.bottom,blocked,a,b);
            if(showHints){
                HWND focus=GetForegroundWindow();
                GUITHREADINFO info{sizeof(GUITHREADINFO)};
                RECT area={anchor.x+x,anchor.y+y,anchor.x+x+w,anchor.y+y+h},bounds{},intersection{};
                bool inside=window ? (focus==window) :
                    (focus && GetWindowRect(focus,&bounds)&&IntersectRect(&intersection,&area,&bounds));
                if(inside&&!minimized&&focus!=toolbar&&GetGUIThreadInfo(GetWindowThreadProcessId(focus,nullptr),&info)) {
                    POINT caret={info.rcCaret.left,info.rcCaret.top};
                    bool valid=info.hwndCaret && ClientToScreen(info.hwndCaret,&caret) && (window||PtInRect(&area,caret));
                    int command=0;
                    if((GetAsyncKeyState(VK_CONTROL)&0x8000) && !(GetAsyncKeyState(VK_MENU)&0x8000)){
                        // Only these fixed application commands can be shown.
                        if(GetAsyncKeyState('C')&0x8000) command=6;
                        else if(GetAsyncKeyState('V')&0x8000) command=7;
                        else if(GetAsyncKeyState('Z')&0x8000) command=8;
                        else if(GetAsyncKeyState('S')&0x8000) command=9;
                        else if(GetAsyncKeyState('A')&0x8000) command=10;
                        else if(GetAsyncKeyState('X')&0x8000) command=11;
                    }
                    if(command && command!=lastCommand)events<<t<<",0,0,"<<command<<"\n";
                    else if(!command&&valid&&!a&&!b&&lastOwner==info.hwndCaret&&
                            (lastCaret.x!=caret.x||lastCaret.y!=caret.y)&&t-lastActivity>.035){
                        events<<t<<",0,0,5\n"; lastActivity=t;
                    }
                    lastCommand=command;lastOwner=valid?info.hwndCaret:nullptr;lastCaret=caret;
                }else{lastOwner=nullptr;lastCommand=0;}
            }
#else
            if(scenario==L"pointer"){
                const auto& r=gpu.viewport;
                const bool first=t>.17&&t<.31,second=t>.71&&t<.85,stop=t>1.05;
                const int px=t<.5?240:720,py=t<.5?135:405;
                pointer.sample(events,t,px,py,gpu.inputW,gpu.inputH,w,h,r.left,r.top,r.right,r.bottom,stop,first||second||stop,false);
            }
#endif
            nextPoll=t+.006;
            const int pending=marks.exchange(0);
            for(int i=0;i<pending;i++)events<<t<<",0,0,4\n";
        }
        if(t>=nextFlush){
            events.flush();mic.checkpoint();system.checkpoint();
            nextFlush=t+1;
        }
        // Drain overdue slots using the last converted frame. Otherwise
        // an expensive conversion shortens the movie and shifts every cue.
        const auto due=uint64_t(t*fps)+1;
        if(due>movie.count+fps*5){std::cout<<"overloaded"<<std::endl;break;}
        if(movie.count>=due){Sleep(2);continue;}
        for(int burst=0;movie.count<due&&burst<4;++burst){
            master.frame(pixels);
            movie.write(pixels,converted.get());
        }
    }
    if(sourceLost.load())std::cout<<"sourceLost"<<std::endl;
    session.Close(); pool.Close();
    timeEndPeriod(1);
    if(!movie.count){phase=sourceLost?"source":"frames";throw hresult_error(E_ABORT,L"No frames");}
    const auto finalCount=uint64_t(t*fps)+1;
    if(movie.count<finalCount && finalCount<=movie.count+fps*5){
        while(movie.count<finalCount){master.frame(pixels);movie.write(pixels,converted.get());}
    }
    const double videoEnd=double(movie.count)/fps;
    system.finish(videoEnd);mic.finish(videoEnd);events.close();
    phase="finalize";
    check_hresult(movie.sink->Finalize());
    if(movie.fragments){movie.fragments->Shutdown();movie.file->Close();}
    if(!master.close())std::cout<<"masterFailed\n";
    std::cout<<"done "<<movie.count<<" "<<fps<<"\n"<<std::flush;
    return 0;
}
int wmain(int argc,wchar_t** argv) {
    try{return run(argc,argv);}
    catch(hresult_error const& e){std::cerr<<"["<<phase<<"] "<<std::hex<<uint32_t(e.code().value)<<" "<<to_string(e.message())<<"\n";}
    catch(std::exception const& e){std::cerr<<"["<<phase<<"] "<<e.what()<<"\n";}
    return 1;
}
