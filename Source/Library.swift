import Foundation
import CryptoKit

struct Exchange: Codable {
    let id: String
    var q: String
    var a: String
    var ts: String
}
struct Conversation: Encodable {
    let id: String
    let title: String
    let cwd: String
    let batch: Bool
    let turns: [Exchange]
    // A replaced rollout can keep the same title, turn count and message IDs.
    // Use the reader generation instead of rehashing all previous text each minute.
    let generation: UUID
    private enum CodingKeys: String, CodingKey { case id, title, cwd, batch, turns }
}
struct Asset: Codable {
    let id: String, name: String, path: String, root: String, ext: String
    let size: Int, time: Double, depth: Int
}
struct Catalog: Encodable {
    var threads: [Conversation] = []
    var files: [Asset] = []
    var errors = 0
    var limited = false
    var base: String = ""
    var changeToken: String {
        let chats = threads.map { "\($0.generation)|\($0.title)|\($0.turns.count)" }
        let assets = files.map { "\($0.id)|\($0.time)|\($0.size)|\($0.ext)" }
        return digest((chats + assets).joined(separator:"\n") + "|\(errors)|\(limited)")
    }
}
func digest(_ s: String) -> String {
    SHA256.hash(data: Data(s.utf8)).prefix(12).map {String(format: "%02x", $0)}.joined()
}
enum Privacy {
    static let expressions: [(NSRegularExpression,String)] = [
        (#"(?s)-----BEGIN [^\n]*PRIVATE KEY-----.*?(?:-----END [^\n]*PRIVATE KEY-----|\z)"#, "〔已隐藏密钥〕"),
        (#"(?i)\b(?:sk-[\w-]{16,}|gh[pousr]_[\w-]{16,}|github_pat_[\w-]{15,}|xox[baprs]-[\w-]{10,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{8,}\.[\w-]{6,}\.[\w-]{6,})"#, "〔已隐藏〕"),
        (#"(?i)(bearer\s+|(?:password|passwd|passphrase|secret|auth[_-]?token|api[_-]?key|access[_-]?token|cookie|token|密码|口令|密钥)["']?\s*[:=：]\s*["']?)[^\s"',;，。&]{3,}"#, "$1〔已隐藏〕"),
        (#"(?i)\b(?:vless|vmess|trojan|ss|socks5)://\S+|(?<=://)[^/\s@]+:[^/\s@]+@"#, "〔已隐藏〕"),
    ].map { (try! NSRegularExpression(pattern:$0.0), $0.1) }
    static func scrub(_ s: String, max: Int = 60000) -> String {
        var text = s.trimmingCharacters(in: .whitespacesAndNewlines)
        if text.utf8.count > max {
            text = String(decoding:text.utf8.prefix(max),as:UTF8.self) + "\n…〔长文本节选〕"
        }
        for (re, replacement) in expressions {
            text = re.stringByReplacingMatches(in: text, range: NSRange(text.startIndex...,in:text), withTemplate: replacement)
        }
        return text
    }
}

// One reader per rollout. Only explicit user text and final replies are kept.
// No database access, no tool calls, no attachments and no serialized history cache.
private final class Reader {
    let generation = UUID()
    var id = "", cwd = "", source = ""
    var skip = false
    var turns: [Exchange] = []
    var pending: [String: (String,String)] = [:]
    var latestKey = ""
    var seen = Set<String>()
    var offset: Int64 = 0
    var size: Int64 = -1
    var inode: UInt64 = 0
    var date = Date.distantPast
    var error = false

    func visit(_ bytes: UnsafePointer<UInt8>, length: Int) -> Int32 {
        let data = Data(bytesNoCopy: UnsafeMutableRawPointer(mutating: bytes), count:length, deallocator:.none)
        guard let e = (try? JSONSerialization.jsonObject(with:data)) as? [String:Any],
              let type = e["type"] as? String, let p = e["payload"] as? [String:Any] else {return 0}
        if type == "session_meta" {
            guard let sid = (p["id"] ?? p["session_id"]) as? String, UUID(uuidString:sid) != nil,
                  p["source"] is String, p["agent_role"] == nil, p["parent_thread_id"] == nil else {skip = true; return 1}
            id = sid
            source = p["thread_source"] as? String ?? ""
            if ["guardian_review","subagent","memory_consolidation"].contains(source) {skip = true; return 1}
            if let c = p["cwd"] as? String, c.hasPrefix("/") { cwd = URL(fileURLWithPath:c).standardizedFileURL.path }
            return 0
        }
        guard !id.isEmpty, type == "response_item", p["type"] as? String == "message",
              let role = p["role"] as? String, let contents = p["content"] as? [[String:Any]],
              let ts = e["timestamp"] as? String else {return 0}
        let meta = p["internal_chat_message_metadata_passthrough"] as? [String:Any]
        let key = meta?["turn_id"] as? String ?? latestKey
        let token = (p["id"] as? String) ?? ts + role
        if role == "user" {
            let kinds = meta?["content_item_kinds"] as? [String] ?? []
            var text: [String] = []
            var attachment = false
            for (i,c) in contents.enumerated() {
                if i < kinds.count && !kinds[i].hasPrefix("user.") {continue}
                if c["type"] as? String == "input_image" {attachment = true; continue}
                guard c["type"] as? String == "input_text", let t = c["text"] as? String else {continue}
                let intro = t.prefix(150).trimmingCharacters(in:.whitespacesAndNewlines)
                if ["<environment_context>","<turn_aborted>","<skill>","<permissions instructions>","<subagent_notification>","# AGENTS.md instructions","<collaboration_mode>","<app-context>","<image>"].contains(where: {intro.hasPrefix($0)}) {continue}
                text.append(t)
            }
            let q = Privacy.scrub(text.joined(separator:"\n"),max:20000)
            guard (!q.isEmpty || attachment), seen.insert(token).inserted else {return 0}
            latestKey = meta?["turn_id"] as? String ?? token
            let prior = pending[latestKey]?.0
            pending[latestKey] = (Privacy.scrub([prior, q.isEmpty ? "〔图片提问〕" : q].compactMap{$0}.joined(separator:"\n"),max:20000),ts)
        } else if role == "assistant", p["phase"] as? String == "final_answer" {
            let a = contents.compactMap { c in c["type"] as? String == "output_text" ? c["text"] as? String : nil }.joined(separator:"\n")
            guard !a.isEmpty,seen.insert(token).inserted else { return 0 }
            let q = pending.removeValue(forKey:key) ?? pending.removeValue(forKey:latestKey)
            let uid = "t-" + digest(id+token)
            turns.append(Exchange(id:uid,q:q?.0 ?? "",a:Privacy.scrub(a),ts:ts))
        }
        return 0
    }
    func thread(title: String?) -> Conversation? {
        guard !skip,!id.isEmpty,!turns.isEmpty else { return nil }
        var t = (title ?? turns.first?.q ?? "").components(separatedBy:.newlines)[0]
        if t.isEmpty || t.count > 90 {t = String(t.prefix(54)) + (t.isEmpty ? "未命名对话" : "…")}
        let batch = source.hasPrefix("agent_") && (turns.count <= 1 || source == "agent_forked_thread")
        return Conversation(id:id,title:Privacy.scrub(t),cwd:cwd,batch:batch,turns:turns,generation:generation)
    }
}
private func ingestLine(_ bytes:UnsafePointer<UInt8>?, _ length:Int, _ handle:UnsafeMutableRawPointer?) -> Int32 {
    guard let bytes, let handle else {return 1}
    return autoreleasepool { Unmanaged<Reader>.fromOpaque(handle).takeUnretainedValue().visit(bytes,length:length) }
}

final class Library {
    private let fm = FileManager.default
    private var readers: [String:Reader] = [:]
    private let codex: URL
    private let documents: URL
    init(home:URL = FileManager.default.homeDirectoryForCurrentUser) {
        codex = home.appendingPathComponent(".codex")
        documents = home.appendingPathComponent("Documents/Codex")
    }
    private func titles() -> [String:String] {
        var dict: [String:String] = [:]
        if let index = try? String(contentsOf:codex.appendingPathComponent("session_index.jsonl"),encoding:.utf8) {
            for line in index.split(separator:"\n") {
                if let d = try? JSONSerialization.jsonObject(with:Data(line.utf8)) as? [String:Any],
                   let id = d["id"] as? String,let title = d["thread_name"] as? String {dict[id] = title}
            }
        }
        return dict
    }
    func scan() -> Catalog {
        var result = Catalog()
        let map = titles()
        result.base = documents.path
        let sessionRoot = codex.appendingPathComponent("sessions")
        let enumerator = fm.enumerator(at:sessionRoot,includingPropertiesForKeys:[.isSymbolicLinkKey],options:[.skipsHiddenFiles,.skipsPackageDescendants])
        if enumerator == nil { result.errors += 1 }
        var live: [String:Reader] = [:]
        var ids: [String:Conversation] = [:]
        var jobs: [(URL,Reader,Bool,Int64,Date,UInt64)] = []
        while let file = enumerator?.nextObject() as? URL {
            let zip = file.lastPathComponent.hasSuffix(".jsonl.zst")
            guard (zip || file.pathExtension == "jsonl"),file.lastPathComponent.hasPrefix("rollout-"),
                let attr = try? fm.attributesOfItem(atPath:file.path),
                attr[.type] as? FileAttributeType == .typeRegular,
                let size = (attr[.size] as? NSNumber)?.int64Value, let mod = attr[.modificationDate] as? Date else {continue}
            let ino = (attr[.systemFileNumber] as? NSNumber)?.uint64Value ?? 0
            var reader = readers[file.path] ?? Reader()
            if reader.inode != ino || size < reader.size || (reader.date != mod && (zip || reader.size == size)) || reader.error {reader = Reader()}
            if !reader.skip && reader.size != size {
                jobs.append((file,reader,zip,size,mod,ino))
            }
            live[file.path] = reader
        }
        // A reader belongs to one file. Reading large conversations in parallel
        // keeps initial load short, with a fixed upper bound on active buffers.
        let work = jobs.sorted{$0.3 > $1.3}
        let pool = OperationQueue()
        pool.maxConcurrentOperationCount = 5
        pool.qualityOfService = .userInitiated
        for (file,reader,zip,size,mod,ino) in work {
            pool.addOperation {
                var pos = reader.offset
                let code = scan_session(file.path, zip ? 1 : 0, zip ? 0 : pos, &pos, ingestLine, Unmanaged.passUnretained(reader).toOpaque())
                reader.size = size; reader.inode = ino; reader.date = mod
                reader.offset = pos
                reader.error = code != 0
            }
        }
        pool.waitUntilAllOperationsAreFinished()
        for reader in live.values {
            if reader.error {result.errors += 1}
            if let c = reader.thread(title:map[reader.id]),(ids[c.id]?.turns.count ?? 0) < c.turns.count {
                ids[c.id] = c
            }
        }
        readers = live
        // Batches can be made visible locally. They are hidden from normal searches.
        result.threads = ids.values.sorted { ($0.turns.last?.ts ?? "",$0.id) > ($1.turns.last?.ts ?? "",$1.id) }
        collectAssets(into:&result)
        return result
    }
    private func children(_ dir:URL) -> [URL] {
        let items = (try? fm.contentsOfDirectory(at:dir,includingPropertiesForKeys:[.isDirectoryKey,.isSymbolicLinkKey],options:[.skipsHiddenFiles])) ?? []
        return items.filter { item in
            let v = try? item.resourceValues(forKeys:[.isSymbolicLinkKey,.isDirectoryKey])
            return v?.isDirectory == true && v?.isSymbolicLink == false
        }
    }
    private func collectAssets(into result:inout Catalog) {
        let primary: Set<String> = ["pdf","md","html","htm","docx","pptx","xlsx","numbers","pages","key","epub"]
        let data: Set<String> = ["csv","txt","tsv","tex","bib","ipynb","zip","gz","tar","tgz","json","png","jpeg","jpg","webp","mp4","mov","svg","mp3","wav","m4a"]
        let skip: Set<String> = ["vendor","node_modules","dist","build","__pycache__","venv","env","target","work","tmp","assets","lib","resources","site-packages","raw","fonts"]
        let keys: Set<URLResourceKey> = [.isRegularFileKey,.isDirectoryKey,.isSymbolicLinkKey,.contentModificationDateKey,.fileSizeKey]
        var count = 0
        for day in children(documents).sorted(by:{$0.lastPathComponent > $1.lastPathComponent}) where day.lastPathComponent.range(of:#"^20\d\d-\d\d-\d\d$"#,options:.regularExpression) != nil {
            for project in children(day) {
                let dir = project.appendingPathComponent("outputs")
                guard let v = try? dir.resourceValues(forKeys:[.isDirectoryKey,.isSymbolicLinkKey]), v.isDirectory == true,v.isSymbolicLink == false,
                    let walk = fm.enumerator(at:dir,includingPropertiesForKeys:Array(keys),options:[.skipsHiddenFiles,.skipsPackageDescendants]) else {continue}
                while let f = walk.nextObject() as? URL {
                    count += 1
                    if count > 60000 || result.files.count >= 8000 {result.limited = true; return}
                    let depth = walk.level
                    let name = f.lastPathComponent
                    if name.hasPrefix("~$") {continue}
                    guard let props = try? f.resourceValues(forKeys:keys),props.isSymbolicLink == false else {continue}
                    let folder = props.isDirectory == true
                    let ext = folder ? "folder" : f.pathExtension.lowercased()
                    if folder {
                        if depth >= 3 || skip.contains(name.lowercased()) || ["app","framework","bundle"].contains(f.pathExtension) {
                            walk.skipDescendants()
                            continue
                        }
                        if depth > 1 {continue}
                    } else {
                        guard props.isRegularFile == true, primary.contains(ext) || (data.contains(ext) && depth <= 2) else {continue}
                        if name.range(of:#"(?i)^(?:credentials?|secrets?|token|config\.local|package(?:-lock)?|auth|passwords?|id_rsa|tsconfig)\."#,options:.regularExpression) != nil {continue}
                    }
                    result.files.append(Asset(id:"f-" + digest(f.path),name:name,path:f.path,root:project.path,ext:ext,size:props.fileSize ?? 0,time:(props.contentModificationDate?.timeIntervalSince1970 ?? 0)*1000,depth:depth))
                }
            }
        }
        result.files.sort {$0.time == $1.time ? $0.path < $1.path : $0.time > $1.time}
    }
}
