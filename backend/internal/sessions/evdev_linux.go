//go:build linux

package sessions

import (
	"encoding/binary"
	"io"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
)

const (
	evKey           = 0x01
	btnMouseLo      = 0x110 // BTN_LEFT
	btnMouseHi      = 0x117 // BTN_TASK
	inputEventBytes = 24    // sizeof(struct input_event) on 64-bit Linux
)

// evdevCounter counts ONLY aggregate key-down and mouse-button-down events.
// It never logs, stores, or transmits raw text, keycodes, or cursor positions.
type evdevCounter struct {
	keystrokes  atomic.Int64
	mouseClicks atomic.Int64

	closed atomic.Bool
	files  []*os.File
	wg     sync.WaitGroup
}

func startEvdevCounter() *evdevCounter {
	paths, err := filepath.Glob("/dev/input/event*")
	if err != nil || len(paths) == 0 {
		return nil
	}

	c := &evdevCounter{}
	for _, p := range paths {
		if !isKeyboardOrMouseDevice(p) {
			continue
		}
		f, err := os.OpenFile(p, os.O_RDONLY, 0)
		if err != nil {
			continue
		}
		c.files = append(c.files, f)
		c.wg.Add(1)
		go func(file *os.File) {
			defer c.wg.Done()

			buf := make([]byte, inputEventBytes)
			for {
				n, err := io.ReadFull(file, buf)
				if err != nil || n != inputEventBytes {
					if c.closed.Load() {
						return
					}
					return
				}

				evType := binary.LittleEndian.Uint16(buf[16:18])
				evCode := binary.LittleEndian.Uint16(buf[18:20])
				evVal := int32(binary.LittleEndian.Uint32(buf[20:24]))

				// Count only initial press (value == 1), ignore auto-repeat (2) & release (0).
				if evType != evKey || evVal != 1 {
					continue
				}
				if evCode >= btnMouseLo && evCode <= btnMouseHi {
					c.mouseClicks.Add(1)
				} else if evCode > 0 && evCode < btnMouseLo {
					c.keystrokes.Add(1)
				}
			}
		}(f)
	}

	if len(c.files) == 0 {
		log.Printf("evdev counter nonaktif (tidak ada akses baca ke device keyboard/mouse)")
		return nil
	}

	log.Printf("evdev counter aktif pada %d device keyboard/mouse (dari %d total, hanya angka agregat)", len(c.files), len(paths))
	return c
}

// isKeyboardOrMouseDevice inspects Linux sysfs capability bitmasks to skip
// irrelevant input devices (audio jacks, power/lid buttons, accelerometers, etc.).
func isKeyboardOrMouseDevice(devPath string) bool {
	base := filepath.Base(devPath)
	evCapPath := filepath.Join("/sys/class/input", base, "device", "capabilities", "ev")
	evRaw, err := os.ReadFile(evCapPath)
	if err != nil {
		// If sysfs isn't readable, fall back to opening the device.
		return true
	}

	evBits, err := strconv.ParseUint(strings.TrimSpace(string(evRaw)), 16, 64)
	if err != nil || (evBits&(1<<evKey)) == 0 {
		return false
	}

	keyCapPath := filepath.Join("/sys/class/input", base, "device", "capabilities", "key")
	keyRaw, err := os.ReadFile(keyCapPath)
	if err != nil {
		return true
	}

	// sysfs prints space-separated 64-bit hex words from highest word to lowest word.
	words := strings.Fields(strings.TrimSpace(string(keyRaw)))
	if len(words) == 0 {
		return false
	}

	wordAt := func(bitIdx int) bool {
		wIdx := bitIdx / 64
		bIdx := bitIdx % 64
		pos := len(words) - 1 - wIdx
		if pos < 0 || pos >= len(words) {
			return false
		}
		v, err := strconv.ParseUint(words[pos], 16, 64)
		if err != nil {
			return false
		}
		return (v & (1 << bIdx)) != 0
	}

	// Mouse / touchpad buttons (BTN_LEFT..BTN_MIDDLE)
	if wordAt(0x110) || wordAt(0x111) || wordAt(0x112) {
		return true
	}
	// Standard QWERTY letter keys (KEY_Q..KEY_P / KEY_A..KEY_L)
	if wordAt(16) && wordAt(17) && wordAt(30) && wordAt(31) {
		return true
	}

	return false
}

func (c *evdevCounter) drain() (keys, clicks int) {
	if c == nil {
		return 0, 0
	}
	return int(c.keystrokes.Swap(0)), int(c.mouseClicks.Swap(0))
}

func (c *evdevCounter) stop() {
	if c == nil {
		return
	}
	c.closed.Store(true)
	for _, f := range c.files {
		_ = f.Close()
	}
}
