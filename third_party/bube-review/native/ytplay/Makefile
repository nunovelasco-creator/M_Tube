# ytplay. See README.md.
#
#   make host           build/host/ytplay, for the tests on this machine
#   make test           unit tests, then the player against the local ffmpeg and fake resolvers
#   make target         build/target/{ytplay,ffmpeg,qjs}: x86-64, glibc 2.27, built in Ubuntu 18.04 (Docker)
#   make check-target   the target binaries' loader, libraries and glibc versions
#   make test-target    the target binaries as root in a privileged container: the drop, the namespace, real video
#
# The in-* targets run inside the container.

DOCKER ?= docker
CFLAGS ?= -O2 -g0 -Wall -Wextra -Wno-unused-parameter -Werror
CFLAGS += -std=gnu11 -Isrc
SRC     = src/ytplay.c src/ring.c src/util.c
HDR     = src/ring.h src/util.h
VERSION = $(shell sed -n 's/.*"version": "\(.*\)".*/\1/p' component.json)
CFLAGS += -DYTPLAY_VERSION='"$(VERSION)"'
IMAGE   = drake1804-ytplay-target
RUN     = $(DOCKER) run --rm --platform linux/amd64 -v "$(CURDIR):/w" -w /w -u $$(id -u):$$(id -g)

.PHONY: host test target check-target test-target in-target clean

host: build/host/ytplay build/host/ytaudio

build/host/ytplay: $(SRC) $(HDR) component.json
	@mkdir -p build/host
	$(CC) $(CFLAGS) -o $@ $(SRC)

build/host/ytaudio: src/ytaudio.c src/util.c src/util.h
	@mkdir -p build/host
	$(CC) $(CFLAGS) -o $@ src/ytaudio.c src/util.c -ldl -lm

build/host/libfakeasound.so: test/fake_asound.c
	@mkdir -p build/host
	$(CC) $(CFLAGS) -shared -fPIC -o $@ test/fake_asound.c

build/host/test_ring: test/test_ring.c src/ring.c src/ring.h
	@mkdir -p build/host
	$(CC) $(CFLAGS) -o $@ test/test_ring.c src/ring.c

build/host/test_util: test/test_util.c src/util.c src/util.h
	@mkdir -p build/host
	$(CC) $(CFLAGS) -o $@ test/test_util.c src/util.c

test: build/host/ytplay build/host/ytaudio build/host/libfakeasound.so build/host/test_ring build/host/test_util
	build/host/test_ring
	build/host/test_util
	python3 test/test_resolve.py
	python3 test/test_compile.py
	python3 test/test_logship.py
	node test/test_player.js
	node test/test_audio.js
	sh test/test_collect.sh

target:
	$(DOCKER) build -q --platform linux/amd64 -t $(IMAGE) docker >/dev/null
	$(RUN) $(IMAGE) make -s in-target
	cp ../../tools/audio-research/probe.sh build/target/probe.sh

in-target:
	@mkdir -p build/target
	$(CC) $(CFLAGS) -Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2 -o build/target/ytplay $(SRC)
	strip build/target/ytplay
	$(CC) $(CFLAGS) -Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2 -o build/target/ytaudio src/ytaudio.c src/util.c -ldl -lm
	strip build/target/ytaudio
	$(CC) $(CFLAGS) -shared -fPIC -o build/target/libfakeasound.so test/fake_asound.c
	sh docker/build_ffmpeg.sh build/target
	sh docker/build_qjs.sh build/target
	sh docker/fetch_ytdlp.sh build/target
	sh docker/fetch_python.sh build/target

check-target: target
	$(RUN) $(IMAGE) sh docker/check_target.sh build/target

# The target binaries as root, as the unit starts them: the drop, the namespace, the stripped ffmpeg on real video.
test-target: check-target
	ffmpeg -hide_banner -loglevel error -y -f lavfi -i testsrc2=size=1280x720:rate=30:duration=20 -f lavfi -i sine=frequency=1000:duration=20 -c:v libx264 -pix_fmt yuv420p -c:a aac build/test-clip.mp4
	ffmpeg -hide_banner -loglevel error -y -f lavfi -i testsrc2=size=320x180:duration=0.1 -frames:v 1 -update 1 build/test-thumb.jpg
	$(DOCKER) run --rm --platform linux/amd64 --privileged -v "$(CURDIR):/w" node:22-bookworm-slim node /w/test/test_root.js
	$(DOCKER) run --rm --platform linux/amd64 -v "$(CURDIR):/w" ubuntu:18.04 sh /w/test/test_real_alsa.sh

clean:
	rm -rf build
