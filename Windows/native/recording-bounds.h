#pragma once
#include <algorithm>
// All inputs come from the selected monitor in physical pixels. Do not
// multiply a virtual-desktop origin by the per-monitor UI scale.
struct PixelBounds { int x=0,y=0,width=0,height=0; };
inline PixelBounds monitorContent(RECT monitor,RECT work,bool hideTaskbar) {
    const RECT r=hideTaskbar?work:monitor;
    const int ox=std::max(monitor.left,r.left),oy=std::max(monitor.top,r.top);
    const int right=std::min(monitor.right,r.right),bottom=std::min(monitor.bottom,r.bottom);
    return {ox-monitor.left,oy-monitor.top,std::max(0,right-ox)&~1,std::max(0,bottom-oy)&~1};
}
