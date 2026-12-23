// Standalone x64 Windows launcher. Only writes the embedded offline page.
typedef unsigned short W;
typedef unsigned int DWORD;
typedef void *HANDLE;
extern int SHGetFolderPathW(void*,int,void*,DWORD,W*);
extern HANDLE CreateFileW(W*,DWORD,DWORD,void*,DWORD,DWORD,void*);
extern int WriteFile(HANDLE,const void*,DWORD,DWORD*,void*);
extern int CloseHandle(HANDLE);
extern long long ShellExecuteW(void*,void*,W*,void*,void*,int);
extern int MessageBoxW(void*,W*,W*,DWORD);
extern void ExitProcess(DWORD);
#include "page.h"
void start(void){
    W path[300];
    W *suffix=L"\\Sentrix-Mod-Studio-1.0.html";
    DWORD count=0;
    if(SHGetFolderPathW(0,0x1c,0,0,path)==0){
        unsigned n=0;
        while(path[n])n++;
        while(*suffix)path[n++]=*suffix++;
        path[n]=0;
        HANDLE file=CreateFileW(path,0x40000000,0,0,2,0x80,0);
        if(file!=(HANDLE)-1){
            int ok=WriteFile(file,page,sizeof(page),&count,0);
            if(CloseHandle(file)&&ok&&count==sizeof(page)&&ShellExecuteW(0,0,path,0,0,1)>32)
                ExitProcess(0);
        }
    }
    MessageBoxW(0,L"Could not save or open the offline page. Check your default browser and Local AppData folder.",L"Sentrix Mod Studio",16);
    ExitProcess(1);
}
