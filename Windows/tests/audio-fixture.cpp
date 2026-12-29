// Drive the production WASAPI reader, clock, mute, WAV and recovery logic
// with deterministic packets. Never start a physical audio client.
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <iostream>
#include <fstream>
#include <vector>
#include <filesystem>
#include <cmath>
#include <array>
#include <stdexcept>
#define DOGSC_AUDIO_FIXTURE 1
#include "../native/audio.h"
namespace fs=std::filesystem;
static void check(bool condition,const char* why){ if(!condition)throw std::runtime_error(why); }

class Packets final:public Microsoft::WRL::RuntimeClass<
    Microsoft::WRL::RuntimeClassFlags<Microsoft::WRL::ClassicCom>,IAudioCaptureClient>{
public:
    std::vector<short> samples;
    unsigned count=0;DWORD flags=0;HRESULT failure=S_OK;
    void block(int frames,int value,bool silent=false) {
        count=frames;
        flags=silent?AUDCLNT_BUFFERFLAGS_SILENT:0;
        samples.assign(2*frames,static_cast<short>(value));
    }
    HRESULT STDMETHODCALLTYPE GetNextPacketSize(UINT32* size) override {
        *size=count;return failure;
    }
    HRESULT STDMETHODCALLTYPE GetBuffer(BYTE** data,UINT32* frames,DWORD* outFlags,UINT64* device,UINT64* clock) override {
        *data=flags?nullptr:reinterpret_cast<BYTE*>(samples.data());
        *frames=count;*outFlags=flags;
        if(device)*device=0;
        if(clock)*clock=0;
        return S_OK;
    }
    HRESULT STDMETHODCALLTYPE ReleaseBuffer(UINT32 n) override {
        if(n!=count)return E_INVALIDARG;
        count=0;return S_OK;
    }
};
static auto fake(Stem& stem,bool mic) {
    auto queue=Microsoft::WRL::Make<Packets>();
    winrt::com_ptr<IAudioCaptureClient> reader;
    reader.copy_from(queue.Get());
    stem.openTest(mic,48000,CapturePcm::format(2,16,false),reader);
    return queue;
}
static short read(const char* path,double t){
    std::ifstream in(path,std::ios::binary);
    in.seekg(44+4*int64_t(std::round(t*48000)));
    short value=0;in.read(reinterpret_cast<char*>(&value),2);
    check(bool(in),"WAV truncated");return value;
}
static void verifyHeader(const char* filename,uint32_t seconds){
    std::ifstream file(filename,std::ios::binary);
    uint32_t h[11]={};file.read(reinterpret_cast<char*>(h),44);
    check(h[0]==0x46464952&&h[6]==48000&&h[10]==seconds*48000*4,"invalid header");
    check(fs::file_size(filename)==44ull+h[10],"physical WAV size");
}
static double first(const char* path,double seconds,int sign){
    int64_t start=std::llround((seconds-.08)*48000);
    std::ifstream in(path,std::ios::binary);in.seekg(44+4*start);
    std::vector<int16_t> samples(2*9600);
    in.read(reinterpret_cast<char*>(samples.data()),samples.size()*2);
    for(size_t i=0;i<samples.size();i+=2){
        check(sign*samples[i]>=0,"wrong source appeared in stem");
        if(sign*samples[i]>1000)return double(start+i/2)/48000;
    }
    throw std::runtime_error("sync pulse missing");
}
static void endpointInventory(){
    winrt::init_apartment(winrt::apartment_type::multi_threaded);
    auto en=winrt::create_instance<IMMDeviceEnumerator>(__uuidof(MMDeviceEnumerator));
    for(bool mic:{false,true}){
        winrt::com_ptr<IMMDeviceCollection> list;
        winrt::check_hresult(en->EnumAudioEndpoints(mic?eCapture:eRender,DEVICE_STATE_ACTIVE,list.put()));
        UINT n=0;winrt::check_hresult(list->GetCount(&n));
        if(n){
            auto current=Stem::endpoint(mic,L"");
            check(bool(current),"default device missing");
        }
        for(UINT i=0;i<n;i++){
            winrt::com_ptr<IMMDevice> d;winrt::check_hresult(list->Item(i,d.put()));
            LPWSTR id=nullptr;winrt::check_hresult(d->GetId(&id));
            auto chosen=Stem::endpoint(mic,id);
            LPWSTR again=nullptr;winrt::check_hresult(chosen->GetId(&again));
            check(wcscmp(id,again)==0,"device changed without consent");
            bool blocked=false;
            try{Stem::endpoint(!mic,id);}catch(const winrt::hresult_error&){blocked=true;}
            check(blocked,"wrong direction accepted");
            CoTaskMemFree(id);CoTaskMemFree(again);
        }
        std::cout<<(mic?"input":"output")<<" endpoints checked "<<n<<"\n";
    }
    bool denied=false;
    try{Stem::endpoint(true,L"{DogSC-Missing-Device}");}catch(const winrt::hresult_error&){denied=true;}
    check(denied,"unknown mic silently fell back to default");
}
static void sampleFormats(){
    std::vector<short> out;
    const unsigned char packed[]={0,0,128,255,255,127};
    CapturePcm::format(2,24,false).append(out,packed,1,false);
    check(out[0]==-32768&&out[1]==32767,"24-bit PCM");
    int32_t mono=0x20000000;
    CapturePcm::format(1,32,false).append(out,reinterpret_cast<BYTE*>(&mono),1,false);
    check(out[2]==8192&&out[3]==8192,"32-bit mono");
    const float channels[]={0,0,.75f,0,0,0};
    CapturePcm::format(6,32,true,0x3f).append(out,reinterpret_cast<const BYTE*>(channels),1,false);
    check(out[4]>0&&out[4]==out[5],"5.1 center channel");
    const float invalid[]={NAN,INFINITY};
    CapturePcm::format(2,32,true).append(out,reinterpret_cast<const BYTE*>(invalid),1,false);
    check(out[6]==0&&out[7]==0,"nonfinite PCM");
    std::cout<<"PCM: packed 24, mono 32, 5.1 dialogue and float nonfinite checks passed\n";
}
static void single(){
    {
        Stem stem;auto q=fake(stem,false);
        for(int i=100;i<200;i++){
            q->block(480,18000);stem.pull((i+1)*.01,false);
        }
        stem.finish(3);
        verifyHeader("system.wav",3);
        check(!fs::exists("mic.wav")&&read("system.wav",.5)==0&&read("system.wav",1.5)==18000&&read("system.wav",2.5)==0,"loopback clock");
        std::cout<<"SIM AV-01 system only 1 s gap / 1 s signal / 1 s gap exact, no mic file\n";
    }
    {
        Stem stem;auto q=fake(stem,true);
        for(int i=0;i<300;i++){
            if(i==110)for(int n=0;n<75;n++){q->block(480,-31000);stem.pull(1.10,true);}
            q->block(480,(i==50||i==150||i==250)?20000:0);
            stem.pull((i+1)*.01,false);
            if(i==200)stem.checkpoint();
        }
        stem.finish(3);
        verifyHeader("mic.wav",3);
        for(double at:{.5,1.5,2.5})check(std::abs(first("mic.wav",at,1)-at)<1./48000,"pause shift");
        check(read("mic.wav",1.11)==0,"paused signal leaked");
        std::cout<<"SIM AV-02 microphone only three impulses at .5, 1.5, 2.5 seconds; 750 ms pause excluded\n";
    }
}
static void failures(){
    for(auto hr:{E_ACCESSDENIED,AUDCLNT_E_DEVICE_INVALIDATED}){
        Stem stem;auto q=fake(stem,true);
        for(int i=0;i<100;i++){
            q->block(480,20349,i==50);stem.pull(.01*(i+1),false,i>=75);
        }
        q->failure=hr;
        bool rejected=false;
        try{stem.pull(1.1,false);}catch(const winrt::hresult_error& e){rejected=e.code()==hr;}
        check(rejected,"error not propagated");
        stem.finish(1);
        verifyHeader("mic.wav",1);
        check(read("mic.wav",.25)>0&&read("mic.wav",.505)==0&&read("mic.wav",.95)==0,"mute/silent packet");
    }
    std::cout<<"SIM AV-04 access denied and device loss; previous audio intact, only chosen source eligible\n";
}
static void dual(){
    Stem system,mic;auto a=fake(system,false),b=fake(mic,true);
    for(int i=0;i<180000;++i){
        const bool accent=(i==50||i==90000||i==179950);
        const auto n=[i](double ppm){return int(std::llround((i+1)*480*(1+ppm))-std::llround(i*480*(1+ppm)));};
        a->block(n(-.00015),accent?12000:0);
        b->block(n(.00015),accent?-18000:0);
        system.pull(.01*(i+1),false);
        mic.pull(.01*(i+1),false);
    }
    system.finish(1800);mic.finish(1800);
    double worst=0;
    for(const char* name:{"system.wav","mic.wav"})verifyHeader(name,1800);
    for(double when:{.5,900.,1799.5}){
        double x=first("system.wav",when,1),y=first("mic.wav",when,-1);
        worst=std::max(worst,std::abs(x-y));
        std::cout<<"sync "<<when<<" s: system "<<(x-when)*1000<<" ms, mic "<<(y-when)*1000<<" ms\n";
    }
    check(worst<.003,"stems exceeded 3 ms drift");
    std::cout<<"SIM AV-03 30 min x 48 kHz stereo with +/-150 ppm; worst intertrack "<<worst*1000<<" ms\n";
}
int main(){
    SetErrorMode(SEM_FAILCRITICALERRORS|SEM_NOGPFAULTERRORBOX);
    try{endpointInventory();sampleFormats();single();failures();dual();return 0;}
    catch(winrt::hresult_error const& e){std::cerr<<std::hex<<uint32_t(e.code().value)<<" "<<winrt::to_string(e.message())<<"\n";return 1;}
    catch(std::exception const&e){std::cerr<<e.what()<<"\n";return 1;}
}
