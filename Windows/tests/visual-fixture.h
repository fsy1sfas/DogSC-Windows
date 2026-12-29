#pragma once
// A WinRT visual tree rendered by the compositor. This test never creates
// a visible HWND, moves the mouse, or reads a user's camera, screen or sound.
#include <winrt/Windows.System.h>
#include <winrt/Windows.UI.Composition.h>
#include <winrt/Windows.UI.h>
#include <winrt/Windows.Foundation.Numerics.h>
#include <DispatcherQueue.h>
#pragma comment(lib,"CoreMessaging.lib")
struct CaptureFixture {
    winrt::Windows::System::DispatcherQueueController queue{nullptr};
    winrt::Windows::UI::Composition::Compositor compositor{nullptr};
    winrt::Windows::UI::Composition::ContainerVisual root{nullptr};
    winrt::Windows::UI::Composition::SpriteVisual dot{nullptr},body{nullptr};
    winrt::Windows::UI::Composition::ContainerVisual texture{nullptr};
    double last=-1;
    bool paused=false,minimized=false,rebind=false;
    std::wstring scenario;
    int step=0;
    winrt::Windows::UI::Composition::ContainerVisual hostRoot{nullptr};
    auto layer(float x,float y,float width,float height,winrt::Windows::UI::Color rgb) {
        auto layer=compositor.CreateSpriteVisual();
        layer.Size({width,height});layer.Offset({x,y,0});
        layer.Brush(compositor.CreateColorBrush(rgb));
        root.Children().InsertAtTop(layer);
        return layer;
    }
    auto make(bool detailed,const std::wstring& option) {
        scenario=option;
        DispatcherQueueOptions opt{sizeof(opt),DQTYPE_THREAD_CURRENT,DQTAT_COM_NONE};
        winrt::check_hresult(CreateDispatcherQueueController(opt,reinterpret_cast<PDISPATCHERQUEUECONTROLLER*>(winrt::put_abi(queue))));
        compositor=winrt::Windows::UI::Composition::Compositor();
        root=compositor.CreateContainerVisual(); root.Size({960,540});
        layer(0,0,960,540,{255,240,0,230});
        body=layer(100,60,760,420,{255,12,194,63});
        dot=layer(135,180,54,42,{255,244,138,18});
        if(detailed){
            texture=compositor.CreateContainerVisual();
            texture.Size({1920,540});
            root.Children().InsertAtTop(texture);
            unsigned seed=31;
            for(int y=0;y<540;y+=18)for(int x=0;x<1920;x+=18){
                seed=seed*1664525U+1013904223U;
                auto tile=compositor.CreateSpriteVisual();
                tile.Size({18,18});tile.Offset({float(x),float(y),0});
                tile.Brush(compositor.CreateColorBrush({255,uint8_t(seed>>16),uint8_t(seed>>8),uint8_t(seed)}));
                texture.Children().InsertAtTop(tile);
            }
        }
        if(option==L"occluded"||option==L"cover"){
            hostRoot=compositor.CreateContainerVisual();
            hostRoot.Size({960,540});
            hostRoot.Children().InsertAtTop(root);
            auto cover=compositor.CreateSpriteVisual();
            cover.Size({960,540});
            cover.Brush(compositor.CreateColorBrush({255,26,18,248}));
            hostRoot.Children().InsertAtTop(cover);
            if(option==L"cover")return winrt::Windows::Graphics::Capture::GraphicsCaptureItem::CreateFromVisual(hostRoot);
        }
        return winrt::Windows::Graphics::Capture::GraphicsCaptureItem::CreateFromVisual(root);
    }
    void changeView(float width,float height){
        root=compositor.CreateContainerVisual();
        root.Size({width,height});
        layer(0,0,width,height,{255,240,0,230});
        body=layer(60,35,width-120,height-70,{255,12,194,63});
        dot=layer(135,180,54,42,{255,244,138,18});
        rebind=true;
    }
    void update(double t,bool pause){
        MSG msg{};
        while(PeekMessageW(&msg,nullptr,0,0,PM_REMOVE)){TranslateMessage(&msg);DispatchMessageW(&msg);}
        if(scenario==L"resize"){
            if(t>.5&&step==0){changeView(720,480);step++;}
            if(t>1.1&&step==1){minimized=true;root.IsVisible(false);step++;}
            if(t>1.5&&step==2){
                changeView(960,540);minimized=false;
                body.Brush(compositor.CreateColorBrush({255,249,192,15}));
                ++step;
            }
        }
        if(pause!=paused){
            paused=pause;
            body.Brush(compositor.CreateColorBrush(pause?winrt::Windows::UI::Color{255,0,0,240}:winrt::Windows::UI::Color{255,12,194,63}));
        }
        if(t>=last+.008){
            dot.Offset({float((step==1?320:434)+(step==1?240:290)*std::sin(t*3)),180,0});
            if(texture)texture.Offset({-float(int(2450*t)%916),0,0});
            last=t;
        }
    }
};
