// Inspect only binaries freshly built by the release script.
package main

import (
	"debug/buildinfo"
	"debug/elf"
	"debug/macho"
	"debug/pe"
	"fmt"
	"os"
)

func must(e error) {
	if e != nil {
		panic(e)
	}
}
func require(ok bool, msg string) {
	if !ok {
		panic(msg)
	}
}

func main() {
	if len(os.Args) != 4 {
		panic("expected OS, architecture and local output file")
	}
	target, arch, path := os.Args[1], os.Args[2], os.Args[3]
	info, err := buildinfo.ReadFile(path)
	must(err)
	settings := map[string]string{}
	for _, s := range info.Settings {
		settings[s.Key] = s.Value
	}
	require(settings["GOOS"] == target && settings["GOARCH"] == arch && settings["CGO_ENABLED"] == "0", "wrong build target or cgo enabled")
	require(info.Path == "envfreept.local/workbench" && len(info.Deps) == 0, "unexpected module")
	switch target {
	case "windows":
		f, err := pe.Open(path)
		must(err)
		defer f.Close()
		expected := map[string]uint16{"amd64": pe.IMAGE_FILE_MACHINE_AMD64, "arm64": pe.IMAGE_FILE_MACHINE_ARM64}
		opt, ok := f.OptionalHeader.(*pe.OptionalHeader64)
		require(ok && f.Machine == expected[arch] && opt.Subsystem == 2, "unexpected Windows subsystem or architecture")
	case "darwin":
		f, err := macho.Open(path)
		must(err)
		defer f.Close()
		expected := map[string]macho.Cpu{"amd64": macho.CpuAmd64, "arm64": macho.CpuArm64}
		require(f.Cpu == expected[arch] && f.Type == macho.TypeExec, "unexpected Mach-O")
	case "linux":
		f, err := elf.Open(path)
		must(err)
		defer f.Close()
		expected := map[string]elf.Machine{"amd64": elf.EM_X86_64, "arm64": elf.EM_AARCH64}
		require(f.Machine == expected[arch] && f.Class == elf.ELFCLASS64, "unexpected ELF")
		for _, prog := range f.Progs {
			require(prog.Type != elf.PT_INTERP, "not a static Linux binary")
		}
	default:
		panic("unexpected OS")
	}
	fmt.Printf("validated %s/%s %s, standard library only\n", target, arch, info.GoVersion)
}
