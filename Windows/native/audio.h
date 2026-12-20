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
#include <ksmedia.h>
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
    void pull(double time, bool paused) {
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
                if(!(flags&AUDCLNT_BUFFERFLAGS_SILENT))
                    value=floating?short(std::clamp(((float*)data)[j],-1.f,1.f)*32767):((short*)data)[j];
                packets.push_back(value);
            }
            check_hresult(input->ReleaseBuffer(n));
            check_hresult(input->GetNextPacketSize(&available));
        }
        if(!packets.empty()) {
            uint64_t end=uint64_t(time*rate), count=packets.size()/2;
            if(end>written+count+rate/50) pad(end-count);
            file.write((char*)packets.data(),packets.size()*2);
            written+=count;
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
