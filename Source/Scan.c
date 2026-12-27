// The source is append-only JSONL. Avoid parsing tool output, embedded images
// and system material. The Swift consumer validates each candidate's schema.
#include "Scan.h"
#include <string.h>
#include <stdio.h>
#include <stdlib.h>
#include <fcntl.h>
#include <unistd.h>
#include <sys/stat.h>

typedef struct { const void *src; size_t size, pos; } Zin;
typedef struct { void *dst; size_t size, pos; } Zout;
extern void *ZSTD_createDStream(void);
extern size_t ZSTD_freeDStream(void *);
extern size_t ZSTD_initDStream(void *);
extern size_t ZSTD_decompressStream(void *, Zout *, Zin *);
extern unsigned ZSTD_isError(size_t);

#define CHUNK (256 * 1024)
#define MAX_LINE (32 * 1024 * 1024)
static int candidate(const uint8_t *line, size_t n) {
    size_t head = n < 640 ? n : 640;
    // e.g. {"timestamp":...,"ordinal":...,"type":"response_item","payload":{"type":"message",...}}
    return memmem(line,head,"\"session_meta\"",14) ||
        (memmem(line,head,"\"response_item\"",15) && memmem(line,head,"\"message\"",9) &&
         (memmem(line,head,"\"user\"",6) || memmem(line,head,"\"assistant\"",11)));
}
int scan_session(const char *path, int compressed, int64_t start, int64_t *offset, LineHandler visit, void *context) {
    int fd = open(path, O_RDONLY | O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK);
    struct stat st;
    if (fd < 0) return -1;
    if (fstat(fd, &st) || !S_ISREG(st.st_mode) || lseek(fd, start, SEEK_SET) < 0) { close(fd); return -1; }
    void *zs = compressed ? ZSTD_createDStream() : NULL;
    uint8_t *input = malloc(CHUNK), *output = compressed ? malloc(CHUNK) : NULL;
    size_t cap = 8192, used = 0;
    uint8_t *line = malloc(cap);
    int skip = 0, result = 0;
    int64_t cursor = start;
    *offset = start;
    if (!input || !line || (compressed && (!output || !zs || ZSTD_isError(ZSTD_initDStream(zs))))) { result = -1; goto done; }
    size_t remaining = 0;
    while (1) {
        ssize_t nr = read(fd, input, CHUNK);
        if (nr < 0) { result = -1; break; }
        if (!nr) { if (remaining) result = -1; break; }
        Zin in = {input, (size_t)nr, 0};
        int drain = 0;
        do {
            const uint8_t *p = input;
            size_t n = (size_t)nr;
            if (compressed) {
                Zout out = {output, CHUNK, 0};
                remaining = ZSTD_decompressStream(zs, &out, &in);
                if (ZSTD_isError(remaining)) { result = -1; goto done; }
                p = output; n = out.pos;
                drain = n == CHUNK && remaining;
            } else in.pos = in.size;
            const uint8_t *end = p + n;
            while (p < end) {
                const uint8_t *sep = memchr(p, '\n', (size_t)(end - p));
                size_t len = (size_t)((sep ? sep : end) - p);
                if (used + len > MAX_LINE) skip = 1;
                if (!skip && (used || !sep)) {
                    if (used + len > cap) {
                        while (used + len > cap) cap *= 2;
                        void *bigger = realloc(line, cap);
                        if (!bigger) { result = -1; goto done; }
                        line = bigger;
                    }
                    memcpy(line+used, p, len);
                    used += len;
                    if (used >= 640 && !candidate(line,used)) skip = 1;
                }
                cursor += len + (sep != NULL);
                if (sep) {
                    const uint8_t *a = used ? line : p;
                    size_t b = used ? used : len;
                    *offset = cursor;
                    if (!skip && candidate(a,b) && visit(a,b,context)) goto done;
                    used = 0; skip = 0;
                }
                p += len + (sep != NULL);
            }
        } while (in.pos < in.size || drain);
    }
    if (compressed && used && !skip && candidate(line,used)) visit(line,used,context);
done:
    if (zs) ZSTD_freeDStream(zs);
    free(input); free(output); free(line); close(fd);
    return result;
}
