#pragma once
#include <array>
#include <cstdint>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <vector>
#include <stdexcept>

// PCM mix format supplied by a WASAPI endpoint. A 24-bit value in a
// 32-bit container is left aligned (same top 16 bits as a signed int32).
struct CapturePcm {
    unsigned channels=2,bits=16;
    bool floating=false;
    std::array<std::array<float,2>,32> mix{};
    static CapturePcm format(unsigned channels,unsigned bits,bool floating,unsigned mask=0) {
        if(channels<1 || channels>32 ||
           (floating ? bits!=32 : bits!=8 && bits!=16 && bits!=24 && bits!=32))
            throw std::invalid_argument("Unsupported audio format");
        CapturePcm p;
        p.channels=channels;p.bits=bits;p.floating=floating;
        if(channels==1){p.mix[0]={1,1};return p;}
        if(channels==2){p.mix[0]={1,0};p.mix[1]={0,1};return p;}
        // WAVEFORMATEXTENSIBLE speaker positions, ordered by mask bit.
        float left=0,right=0;
        for(unsigned i=0;i<channels;++i) {
            unsigned speaker=mask?(mask&(~mask+1u)):(1u<<i);
            mask&=mask-1;
            switch(speaker) {
            case 1:p.mix[i]={1,0};break;
            case 2:p.mix[i]={0,1};break;
            case 8:p.mix[i]={.35f,.35f};break;
            case 16:case 64:case 512:case 4096:case 32768:p.mix[i]={.707107f,0};break;
            case 32:case 128:case 1024:case 16384:case 131072:p.mix[i]={0,.707107f};break;
            default:p.mix[i]={.707107f,.707107f};break;
            }
            left+=p.mix[i][0];right+=p.mix[i][1];
        }
        const float scale=1/std::max(1.f,std::max(left,right));
        for(auto& lr:p.mix)for(auto& v:lr)v*=scale;
        return p;
    }
    int16_t decode(const unsigned char* sample) const {
        if(floating) {
            float v;std::memcpy(&v,sample,4);
            return std::isfinite(v)?static_cast<int16_t>(std::clamp(v,-1.f,1.f)*32767.f):0;
        }
        if(bits==8)return int16_t((int(sample[0])-128)*256);
        int16_t v;
        std::memcpy(&v,sample+bits/8-2,sizeof(v));
        return v;
    }
    void append(std::vector<short>& out,const unsigned char* data,size_t frames,bool silence) const {
        const size_t old=out.size();
        out.resize(old+2*frames);
        if(silence||!data)return;
        auto* dst=out.data()+old;
        if(channels==2&&bits==16&&!floating){std::memcpy(dst,data,frames*4);return;}
        const unsigned bytes=bits/8;
        for(size_t i=0;i<frames;i++,data+=bytes*channels) {
            if(channels<=2){
                dst[2*i]=decode(data);
                dst[2*i+1]=channels==1?dst[2*i]:decode(data+bytes);
            }else{
                float l=0,r=0;
                for(unsigned j=0;j<channels;j++){
                    const auto n=decode(data+bytes*j);
                    l+=n*mix[j][0]; r+=n*mix[j][1];
                }
                dst[2*i]=static_cast<short>(std::clamp(l,-32768.f,32767.f));
                dst[2*i+1]=static_cast<short>(std::clamp(r,-32768.f,32767.f));
            }
        }
    }
};
