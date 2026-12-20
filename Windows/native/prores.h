#pragma once
#include <string>
// Optional local FFmpeg. The original NV12 capture goes to ProRes before the
// separate editing proxy is encoded. No shell and no network input.
class ProResWriter {
    HANDLE writer = nullptr, process = nullptr;
    bool okay = true;
public:
    void start(const wchar_t* executable, int w,int h,int fps) {
        if(!executable || !*executable)return;
        SECURITY_ATTRIBUTES sa={sizeof(sa),nullptr,TRUE};
        HANDLE reader=nullptr;
        if(!CreatePipe(&reader,&writer,&sa,1048576))winrt::throw_last_error();
        SetHandleInformation(writer,HANDLE_FLAG_INHERIT,0);
        const auto log=CreateFileW(L"prores.log",GENERIC_WRITE,FILE_SHARE_READ,&sa,CREATE_ALWAYS,0,nullptr);
        STARTUPINFOW si={sizeof(si)};
        PROCESS_INFORMATION pi={};
        si.dwFlags=STARTF_USESTDHANDLES;si.hStdInput=reader;si.hStdOutput=si.hStdError=log;
        std::wstring cmd=L"ffmpeg.exe -n -hide_banner -loglevel error -f rawvideo -pixel_format nv12 -video_size ";
        cmd+=std::to_wstring(w)+L"x"+std::to_wstring(h)+L" -framerate "+std::to_wstring(fps);
        cmd+=L" -i pipe:0 -an -c:v prores_ks -profile:v 2 -pix_fmt yuv422p10le -threads 6 -movflags +frag_keyframe+empty_moov screen-master.mov";
        const auto success=CreateProcessW(executable,cmd.data(),nullptr,nullptr,TRUE,CREATE_NO_WINDOW,nullptr,nullptr,&si,&pi);
        CloseHandle(reader);CloseHandle(log);
        if(!success)throw winrt::hresult_error(E_FAIL,L"Cannot open the optional ProRes encoder");
        process=pi.hProcess;CloseHandle(pi.hThread);
    }
    void frame(const std::vector<BYTE>& nv12) {
        if(!writer || !okay)return;
        size_t pos=0;
        while(pos<nv12.size()) {
            DWORD copied=0;
            if(!WriteFile(writer,nv12.data()+pos,DWORD(nv12.size()-pos),&copied,nullptr)||!copied){okay=false;return;}
            pos+=copied;
        }
    }
    bool close(){
        if(writer){CloseHandle(writer);writer=nullptr;}
        if(process){
            if(WaitForSingleObject(process,30000)!=WAIT_OBJECT_0)okay=false;
            DWORD status=0;
            if(!GetExitCodeProcess(process,&status)||status!=0)okay=false;
            CloseHandle(process);process=nullptr;
        }
        return okay;
    }
    ~ProResWriter(){close();}
};
