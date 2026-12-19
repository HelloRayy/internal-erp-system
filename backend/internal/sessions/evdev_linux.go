//go:build linux

package sessions

import (
	"encoding/binary"
	"io"
	"log"
	"os"
	"path/filepath"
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
		log.Printf("evdev counter nonaktif (tidak ada akses baca ke /dev/input/event*)")
		return nil
	}

	log.Printf("evdev counter aktif pada %d device (hanya angka agregat)", len(c.files))
	return c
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
