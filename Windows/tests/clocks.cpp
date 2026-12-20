#include "../native/clocks.h"
#include <iostream>
#include <sstream>
#include <cassert>
int main(){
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