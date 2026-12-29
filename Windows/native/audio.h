#pragma once
#include <mmdeviceapi.h>
#include <functiondiscoverykeys_devpkey.h>
#include <iostream>
#include <string>
inline int availableDevices(){
    using namespace winrt;
    auto catalog=create_instance<IMMDeviceEnumerator>(__uuidof(MMDeviceEnumerator));
    for(auto flow:{eCapture,eRender}) {
        com_ptr<IMMDeviceCollection> devices;
        check_hresult(catalog->EnumAudioEndpoints(flow,DEVICE_STATE_ACTIVE,devices.put()));
        UINT n=0; check_hresult(devices->GetCount(&n));
        for(UINT i=0;i<n;i++) {
            com_ptr<IMMDevice> device;com_ptr<IPropertyStore> store;
            if(FAILED(devices->Item(i,device.put()))||FAILED(device->OpenPropertyStore(STGM_READ,store.put()))) continue;
            PROPVARIANT label={}; LPWSTR id=nullptr;
            if(SUCCEEDED(store->GetValue(PKEY_Device_FriendlyName,&label))&&label.vt==VT_LPWSTR&&SUCCEEDED(device->GetId(&id))) {
                auto value=to_string(label.pwszVal);
                for(char& c:value)if(c=='\n'||c=='\r'||c=='\t')c=' ';
                std::cout<<(flow==eCapture?"mic":"system")<<"\t"<<to_string(id)<<"\t"<<value<<"\n";
            }
            PropVariantClear(&label);CoTaskMemFree(id);
        }
    }
    return 0;
}
#include <audioclient.h>
#include "clocks.h"
#include <ksmedia.h>
#include <audioclientactivationparams.h>
#include <wrl.h>
// Application loopback is deliberately fail-closed. Never fall back to
// whole-device loopback when a user asked for only the selected app.
class ProcessAudio final: public Microsoft::WRL::RuntimeClass<
 Microsoft::WRL::RuntimeClassFlags<Microsoft::WRL::ClassicCom>,
 IActivateAudioInterfaceCompletionHandler,Microsoft::WRL::FtmBase> {
public:
    winrt::handle complete{CreateEventW(nullptr,FALSE,FALSE,nullptr)};
    HRESULT result=E_PENDING;
    winrt::com_ptr<IAudioClient> audio;
    STDMETHODIMP ActivateCompleted(IActivateAudioInterfaceAsyncOperation* op) override {
        HRESULT activation=E_FAIL;
        winrt::com_ptr<IUnknown> object;
        result=op->GetActivateResult(&activation,object.put());
        if(SUCCEEDED(result))result=activation;
        if(SUCCEEDED(result)&&object)result=object->QueryInterface(__uuidof(IAudioClient),audio.put_void());
        SetEvent(complete.get());
        return S_OK;
    }
    static winrt::com_ptr<IAudioClient> forWindow(HWND window){
        DWORD pid=0;
        if(!window||!GetWindowThreadProcessId(window,&pid)||!pid)throw winrt::hresult_error(E_INVALIDARG,L"Audio target closed");
        auto cb=Microsoft::WRL::Make<ProcessAudio>();
        AUDIOCLIENT_ACTIVATION_PARAMS args={};
        args.ActivationType=AUDIOCLIENT_ACTIVATION_TYPE_PROCESS_LOOPBACK;
        args.ProcessLoopbackParams.TargetProcessId=pid;
        args.ProcessLoopbackParams.ProcessLoopbackMode=PROCESS_LOOPBACK_MODE_INCLUDE_TARGET_PROCESS_TREE;
        PROPVARIANT p={};p.vt=VT_BLOB;p.blob.cbSize=sizeof(args);p.blob.pBlobData=(BYTE*)&args;
        winrt::com_ptr<IActivateAudioInterfaceAsyncOperation> request;
        winrt::check_hresult(ActivateAudioInterfaceAsync(VIRTUAL_AUDIO_DEVICE_PROCESS_LOOPBACK,__uuidof(IAudioClient),&p,cb.Get(),request.put()));
        if(WaitForSingleObject(cb->complete.get(),10000)!=WAIT_OBJECT_0)throw winrt::hresult_error(E_ABORT,L"Application audio timed out");
        winrt::check_hresult(cb->result);
        if(!cb->audio)throw winrt::hresult_error(E_FAIL,L"Application audio unavailable");
        return cb->audio;
    }
};
#include <fstream>
#include <cmath>
#include <algorithm>
#include <vector>

// Independent WASAPI stems. Anchor packets to the common recording clock so
// that gaps in loopback delivery (a silent desktop) don't collapse the track.
class Stem {
    winrt::com_ptr<IAudioClient> client;
    winrt::com_ptr<IAudioCaptureClient> input;
    std::ofstream file;
    uint32_t rate=0, channels=0, depth=0;
    uint64_t written=0;
    bool floating=false;
    void header() {
        uint32_t size=uint32_t(written*4);
        uint32_t h[]={0x46464952,36+size,0x45564157,0x20746d66,16,0x00020001,rate,rate*4,0x00100004,0x61746164,size};
        file.seekp(0); file.write((char*)h,sizeof h);
    }
    void pad(uint64_t target) {
        static const char silence[16384]={};
        while (written<target) {
            auto n=std::min<uint64_t>(4096,target-written);
            file.write(silence,n*4); written+=n;
        }
    }
public:
    void application(HWND window){
        using namespace winrt;
        client=ProcessAudio::forWindow(window);
        rate=48000;channels=2;depth=16;
        WAVEFORMATEX fmt={WAVE_FORMAT_PCM,2,48000,192000,4,16,0};
        check_hresult(client->Initialize(AUDCLNT_SHAREMODE_SHARED,AUDCLNT_STREAMFLAGS_LOOPBACK|AUDCLNT_STREAMFLAGS_AUTOCONVERTPCM,2000000,0,&fmt,nullptr));
        check_hresult(client->GetService(__uuidof(IAudioCaptureClient),input.put_void()));
        file.exceptions(std::ios::badbit|std::ios::failbit);
        file.open("system.wav",std::ios::binary);header();
        check_hresult(client->Start());
    }
    void open(bool mic,const wchar_t* selected) {
        using namespace winrt;
        auto en=create_instance<IMMDeviceEnumerator>(__uuidof(MMDeviceEnumerator));
        com_ptr<IMMDevice> dev;
        if(selected && *selected)check_hresult(en->GetDevice(selected,dev.put()));
        else check_hresult(en->GetDefaultAudioEndpoint(mic?eCapture:eRender,eConsole,dev.put()));
        check_hresult(dev->Activate(__uuidof(IAudioClient),CLSCTX_ALL,nullptr,client.put_void()));
        WAVEFORMATEX *fmt=nullptr;
        check_hresult(client->GetMixFormat(&fmt));
        rate=fmt->nSamplesPerSec; channels=fmt->nChannels; depth=fmt->wBitsPerSample;
        floating=fmt->wFormatTag==WAVE_FORMAT_IEEE_FLOAT || (fmt->wFormatTag==WAVE_FORMAT_EXTENSIBLE &&
            reinterpret_cast<WAVEFORMATEXTENSIBLE*>(fmt)->SubFormat==KSDATAFORMAT_SUBTYPE_IEEE_FLOAT);
        auto hr=client->Initialize(AUDCLNT_SHAREMODE_SHARED,mic?0:AUDCLNT_STREAMFLAGS_LOOPBACK,2000000,0,fmt,nullptr);
        CoTaskMemFree(fmt); check_hresult(hr);
        if (!((floating && depth==32) || (!floating && depth==16))) throw hresult_error(E_NOTIMPL,L"Unsupported audio format");
        check_hresult(client->GetService(__uuidof(IAudioCaptureClient),input.put_void()));
        file.exceptions(std::ios::badbit|std::ios::failbit);
        file.open(mic?"mic.wav":"system.wav",std::ios::binary); header();
        check_hresult(client->Start());
    }
    void pull(double time, bool paused, bool muted=false) {
        if (!input) return;
        using namespace winrt;
        uint32_t available=0;
        check_hresult(input->GetNextPacketSize(&available));
        std::vector<short> packets;
        while(available) {
            BYTE *data=nullptr; UINT32 n=0; DWORD flags=0;
            check_hresult(input->GetBuffer(&data,&n,&flags,nullptr,nullptr));
            if(!paused) for(uint32_t i=0;i<n;i++) for(int c=0;c<2;c++) {
                auto j=i*channels+(channels==1?0:c);
                short value=0;
                if(!muted && !(flags&AUDCLNT_BUFFERFLAGS_SILENT))
                    value=floating?short(std::clamp(((float*)data)[j],-1.f,1.f)*32767):((short*)data)[j];
                packets.push_back(value);
            }
            check_hresult(input->ReleaseBuffer(n));
            check_hresult(input->GetNextPacketSize(&available));
        }
        if(!packets.empty()) {
            const auto dest=placeAudio(written,static_cast<uint32_t>(packets.size()/2),rate,time,paused);
            if(dest.silence)pad(written+dest.silence);
            if(dest.frames!=packets.size()/2)packets=stretchStereo(packets,dest.frames);
            file.write((char*)packets.data(),packets.size()*2);
            written+=dest.frames;
        }
        if(written>1073000000ULL) throw hresult_error(E_BOUNDS,L"WAV limit");
    }
    void checkpoint(){
        if(!client)return;
        header();file.seekp(0,std::ios::end);file.flush();
    }
    void finish(double t) {
        if(!client)return;
        client->Stop(); pad(uint64_t(t*rate)); header(); file.close();
    }
};
