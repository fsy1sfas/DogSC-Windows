#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include "../native/clocks.h"
#include "../native/recording-bounds.h"
#include <iostream>
#include <sstream>
#include <cassert>
int main(){
    // No desktop access: coordinates are signed Win32 physical pixel values.
    for(const auto& monitor: {RECT{-2560,-144,0,1296},RECT{0,0,1920,1080},RECT{1920,-900,3840,180}}){
        for(const double scale:{1.25,1.5}){
            const int x=monitor.left,y=monitor.top;
            const int bar=int(std::round(40*scale));
            const RECT work{x+bar,y,monitor.right,monitor.bottom};
            const auto all=monitorContent(monitor,work,false);
            const auto crop=monitorContent(monitor,work,true);
            const auto restored=monitorContent(monitor,work,false);
            assert(all.x==0&&all.y==0&&all.width==monitor.right-x&&all.height==monitor.bottom-y);
            assert(crop.x==bar&&crop.width==all.width-bar&&crop.height==all.height);
            assert(restored.width==all.width&&restored.height==all.height&&restored.x==0);
            const int localX=int(std::round(312*scale)),localY=int(std::round(204*scale));
            const int virtualX=x+bar+localX,virtualY=y+localY;
            PointerClock clock;
            std::ostringstream line;
            clock.sample(line,.4,virtualX-x-crop.x,virtualY-y-crop.y,crop.width,crop.height,crop.width,crop.height,0,0,crop.width,crop.height,false,true,false);
            auto text=line.str();std::replace(text.begin(),text.end(),',',' ');
            double time,px,py;int type;std::istringstream stream(text);stream>>time>>px>>py>>type;
            assert(type==1&&std::abs(px*crop.width-localX)<.005&&std::abs(py*crop.height-localY)<.005);
            const auto bottom=monitorContent(monitor,RECT{x,y,monitor.right,monitor.bottom-bar},true);
            assert(bottom.height==all.height-bar&&bottom.width==all.width);
            const auto top=monitorContent(monitor,RECT{x,y+bar,monitor.right,monitor.bottom},true);
            assert(top.y==bar&&top.height==all.height-bar);
            const auto right=monitorContent(monitor,RECT{x,y,monitor.right-bar,monitor.bottom},true);
            assert(right.width==all.width-bar&&right.x==0);
        }
    }
    std::cout<<"SIM REC-06 signed monitor origins, 125 and 150 percent, six crop/click mappings under .005 px\n";
    std::cout<<"SIM REC-16 work-area crop on four sides and return to full monitor bounds\n";
    const unsigned rate=48000;
    auto silent=placeAudio(0,480,rate,1.01,false);
    assert(silent.silence==rate&&silent.frames==480);
    assert(placeAudio(rate,480,rate,1.02,true).frames==0);
    auto gap=placeAudio(rate+480,480,rate,2.01,false);
    assert(gap.silence==rate-480);
    std::cout<<"simulation: loopback leading and interior gaps retained\n";
    int maxError=0,paired=0;
    for(double ppm:{-0.000150,0.000150}){
        uint64_t written=0;
        int hits=0;
        for(int i=1;i<=180000;i++){
            const auto end=std::llround(480*i*(1+ppm));
            const auto begin=std::llround(480*(i-1)*(1+ppm));
            const auto p=placeAudio(written,uint32_t(end-begin),rate,i*.01,false);
            written+=p.silence+p.frames;
            const int error=std::abs(int(written)-480*i);
            maxError=std::max(maxError,error);
            if(i==1||i==90000||i==180000) {assert(error<1000);hits++;}
        }
        assert(hits==3);paired++;
    }
    assert(paired==2&&maxError<1000);
    std::cout<<"simulation: 1800 s, +/-150 ppm, max sample error "<<maxError<<" / "<<rate<<"\n";
    // A deterministic host scheduling pattern must not be interpreted as
    // either a missing packet or a persistent endpoint clock mismatch.
    for(unsigned rateHz:{44100U,48000U,96000U}){
        for(double ppm:{-.00025,0.,.00025}){
            AudioClockFollower loop;
            uint64_t written=0;
            int64_t maxPhase=0;
            for(int k=1;k<=180000;k++){
                const double n=rateHz*.01*(1+ppm);
                const auto count=uint32_t(std::llround(n*k)-std::llround(n*(k-1)));
                const auto p=loop.place(written,count,rateHz,k*.01+.002*std::sin(k*.531),false);
                assert(p.silence==0&&std::abs(int(p.frames)-int(count))<=1);
                written+=p.frames;
                maxPhase=std::max<int64_t>(maxPhase,std::abs(int64_t(written)-int64_t(k)*rateHz/100));
            }
            assert(maxPhase<rateHz/500);
            auto gap=loop.place(written,rateHz/100,rateHz,1801.01,false);
            assert(std::abs(int64_t(gap.silence)-rateHz)<rateHz/500);
        }
    }
    std::cout<<"9 jitter and drift cases: max phase under 2 ms with real gaps preserved\n";
    std::vector<short> wave={0,9,1,8,2,7,3,6,4,5};
    auto stretched=stretchStereo(wave,3);
    assert(stretched[0]==0&&stretched[2]==2&&stretched[4]==4&&stretched[5]==5);
    std::ostringstream out;
    PointerClock pointer;
    auto sample=[&](double t,int x,int y,bool blocked,bool down){
        pointer.sample(out,t,x,y,800,600,1600,900,200,0,1400,900,blocked,down,false);
    };
    sample(.1,200,150,false,true); sample(.2,200,150,false,true);
    sample(.3,200,150,false,false); sample(.4,600,450,false,true);
    sample(.5,600,450,false,false); sample(.6,750,560,true,true);
    sample(.7,850,12,false,true);
    assert(out.str()=="0.1,0.3125,0.25,1\n0.4,0.6875,0.75,1\n0.6,0,0,3\n");
    std::cout<<"simulation: two clicks, no repeated held state or toolbar clicks\n";
}