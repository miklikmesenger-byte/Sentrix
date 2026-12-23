set -eu
mkdir -p build
cd build
python3 -c 'print("static const unsigned char page[]={"+",".join(map(str,open("../index.html","rb").read()))+"};")' >page.h
printf 'LIBRARY KERNEL32.dll\nEXPORTS\nCreateFileW\nWriteFile\nCloseHandle\nExitProcess\n' >kernel32.def
printf 'LIBRARY SHELL32.dll\nEXPORTS\nSHGetFolderPathW\nShellExecuteW\n' >shell32.def
printf 'LIBRARY USER32.dll\nEXPORTS\nMessageBoxW\n' >user32.def
gcc -I. -S -Os -mabi=ms -mno-red-zone -fshort-wchar -fno-stack-protector -fno-asynchronous-unwind-tables -fno-merge-constants -fpie -ffreestanding ../windows.c -o win.s
sed -E 's/^\s*\.section\s+\.rodata.*/.text/' win.s | as -o win.o
objcopy -O pe-x86-64 -R .comment -R .note.GNU-stack win.o win.obj
for lib in kernel32 shell32 user32; do
  awk 'NR>2{print ".globl "$1"\n"$1": ret"}' "$lib.def" | as -o stub.o
  objcopy -O pe-x86-64 stub.o stub.obj
  ld -mi386pep --shared --out-implib "$lib.a" -o stub.dll stub.obj "$lib.def"
done
ld -mi386pep --subsystem windows -e start --no-insert-timestamp -s -o Sentrix-Mod-Studio.exe win.obj kernel32.a shell32.a user32.a
