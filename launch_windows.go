//go:build windows

package main

import (
	"fmt"
	"runtime"
	"syscall"
	"unsafe"
)

func launch(url string) error {
	proc := syscall.NewLazyDLL("shell32.dll").NewProc("ShellExecuteW")
	if e := proc.Find(); e != nil {
		return e
	}
	op, _ := syscall.UTF16PtrFromString("open")
	dest, err := syscall.UTF16PtrFromString(url)
	if err != nil {
		return err
	}
	res, _, _ := proc.Call(0, uintptr(unsafe.Pointer(op)), uintptr(unsafe.Pointer(dest)), 0, 0, 1)
	runtime.KeepAlive(op)
	runtime.KeepAlive(dest)
	if res <= 32 {
		return fmt.Errorf("browser open failed (%d)", res)
	}
	return nil
}
