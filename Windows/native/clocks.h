#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <ostream>
#include <vector>

// One monotonic clock serves the movie and independent source clocks. Do
// not consume packets from the paused interval or collapse loopback silence.
struct AudioPlacement {
    uint64_t silence=0;
    uint32_t frames=0;
};
inline AudioPlacement placeAudio(uint64_t written, uint32_t count, uint32_t rate,
                                 double endTime, bool paused){
    if(paused||count==0||rate==0)return {};
    const auto end=int64_t(std::llround(std::max(0.,endTime)*rate));
    const auto error=end-int64_t(written)-count;
    if(error>int64_t(rate/50))return {uint64_t(error),count};
    // Only correct drift outside a 15 ms scheduling jitter band. Interpolate
    // to the revised length instead of dropping samples at a packet seam.
    if(error<-int64_t(rate*15/1000)){
        const int64_t correction=std::min<int64_t>(std::max(1U,count/128),-error);
        return {0,uint32_t(std::max<int64_t>(1,int64_t(count)-correction))};
    }
    return {0,count};
}
// Shared-mode capture normally delivers 10 ms packets with scheduling jitter.
// A slowly filtered signed phase error allows a slightly slow input clock
// to catch up smoothly, rather than inserting 20 ms of silence every time
// the accumulated error crosses the gap threshold. Real gaps stay silent.
struct AudioClockFollower {
    double drift=0;
    AudioPlacement place(uint64_t written,uint32_t count,uint32_t hz,double t,bool paused) {
        if(paused||count==0||hz==0){drift=0;return {};}
        const auto base=placeAudio(written,count,hz,t,false);
        if(base.silence||base.frames!=count){drift=0;return base;}
        const double error=t*hz-double(written)-count;
        const double alpha=std::min(1.,double(count)/hz/.75);
        drift+=alpha*(error-drift);
        if(std::abs(drift)<hz*.0007||count<16)return base;
        const int move=drift>0?1:-1;
        // One frame of correction per typical audio quantum. Compensate the
        // filter itself so it does not overshoot the target after a correction.
        drift-=move;
        return {0,static_cast<uint32_t>(int(count)+move)};
    }
};
inline std::vector<short> stretchStereo(const std::vector<short>& src,size_t count){
    const size_t n=src.size()/2;
    if(!n||!count)return {};
    std::vector<short> output(2*count);
    for(size_t i=0;i<count;i++){
        const double t=count==1?0:double(i)*(n-1)/(count-1);
        const size_t j=std::min(size_t(t),n-1),k=std::min(j+1,n-1);
        for(size_t c=0;c<2;c++)output[i*2+c]=short(std::lround(src[2*j+c]+(src[2*k+c]-src[2*j+c])*(t-j)));
    }
    return output;
}
struct PointerClock {
    bool inside=false,left=false,right=false;
    long previousX=-99999,previousY=-99999;
    void sample(std::ostream &out,double time,long x,long y,int width,int height,
                int outputWidth,int outputHeight,long x0,long y0,long x1,long y1,
                bool blocked,bool a,bool b){
        const bool visible=x>=0&&y>=0&&x<width&&y<height&&!blocked;
        if(visible&&(!inside||x!=previousX||y!=previousY||(a&&!left)||(b&&!right))){
            const double nx=(x0+(x1-x0)*x/double(width))/outputWidth;
            const double ny=(y0+(y1-y0)*y/double(height))/outputHeight;
            out<<time<<","<<nx<<","<<ny<<","<<(a&&!left?1:b&&!right?2:0)<<"\n";
        }
        if(!visible&&inside)out<<time<<",0,0,3\n";
        previousX=x;previousY=y;left=a;right=b;inside=visible;
    }
};