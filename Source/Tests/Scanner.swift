import Foundation

@main struct ScannerTests {
    static func main() throws {
        let fm = FileManager.default, home=fm.temporaryDirectory.appendingPathComponent("echo-test-"+UUID().uuidString)
        let root=home.appendingPathComponent(".codex/sessions/2026/11/29")
        let job=home.appendingPathComponent("Documents/Codex/2026-11-29/example")
        let files=job.appendingPathComponent("outputs")
        try fm.createDirectory(at:root,withIntermediateDirectories:true)
        try fm.createDirectory(at:files,withIntermediateDirectories:true)
        defer {try? fm.removeItem(at:home)}
        let path=root.appendingPathComponent("rollout-main.jsonl")
        let id=UUID().uuidString
        func line(_ tag:String,_ p:[String:Any]) throws -> String {
            let d=try JSONSerialization.data(withJSONObject:["timestamp":"2026-11-29T05:20:41.090Z","type":tag,"payload":p],options:.sortedKeys)
            return String(decoding:d,as:UTF8.self)+"\n"
        }
        func msg(_ i:String,_ role:String,_ text:String,_ phase:String = "") throws -> String {
            let kind=role=="user" ? "input_text" : "output_text"
            let p:[String:Any]=["type":"message","id":i,"role":role,"phase":phase,"content":[["type":kind,"text":text]]]
            // Rollout messages put the message type and role before long content.
            return "{\"timestamp\":\"2026-11-29T05:20:41.090Z\",\"type\":\"response_item\",\"payload\":{\"type\":\"message\",\"role\":\"\(role)\",\"content\":"+String(decoding:try JSONSerialization.data(withJSONObject:p["content"]!),as:UTF8.self)+",\"phase\":\"\(phase)\",\"id\":\"\(i)\"}}\n"
        }
        let q="Markdown 怎么插入表格？"
        let source=try line("session_meta",["id":id,"source":"vscode","thread_source":"user","cwd":job.path])
            + msg("e","user","<environment_context>no</environment_context>")
            + msg("0","user",q) + msg("c","assistant","comment","commentary")
            + line("response_item",["type":"custom_tool_call_output","output":String(repeating:"do not index",count:95000)])
            + msg("f1","assistant","Answer\napi_key=abcdef1234567890","final_answer")
        try source.write(to:path,atomically:true,encoding:.utf8)
        let hidden=try line("session_meta",["id":UUID().uuidString,"source":["subagent":"agent"]]) + msg("0","user","ignored") + msg("f1","assistant","ignored","final_answer")
        try hidden.write(to:root.appendingPathComponent("rollout-child.jsonl"),atomically:true,encoding:.utf8)
        try "file".write(to:files.appendingPathComponent("Example.md"),atomically:true,encoding:.utf8)
        try "skip".write(to:files.appendingPathComponent("secrets.json"),atomically:true,encoding:.utf8)
        try fm.createSymbolicLink(at:files.appendingPathComponent("skip.md"),withDestinationURL:path)
        let lib=Library(home:home)
        let first=lib.scan()
        precondition(first.threads.count==1 && first.threads[0].turns.count==1)
        let answer=first.threads[0].turns[0]
        precondition(answer.q==q && !answer.a.contains("abcdef") && answer.a.contains("隐藏"))
        precondition(first.files.count==1 && first.files[0].name=="Example.md")
        let fh=try FileHandle(forWritingTo:path)
        try fh.seekToEnd()
        let extra=try msg("1","user","Second question")+msg("f2","assistant","新回复","final_answer")
        let bytes=Data(extra.utf8)
        try fh.write(contentsOf:bytes.dropLast(4))
        precondition(lib.scan().threads[0].turns.count==1)
        try fh.write(contentsOf:bytes.suffix(4))
        try fh.close()
        for _ in 1...2 {
            let next=lib.scan().threads[0].turns
            precondition(next.count==2 && next[1].q=="Second question" && next[1].a=="新回复" && next[0].id==answer.id)
        }
        try source.write(to:path,atomically:true,encoding:.utf8)
        precondition(lib.scan().threads[0].turns.count==1)
        let stable=lib.scan()
        precondition(stable.changeToken==lib.scan().changeToken)
        try source.replacingOccurrences(of:"Answer",with:"Edited").write(to:path,atomically:true,encoding:.utf8)
        let edited=lib.scan()
        precondition(edited.threads[0].turns[0].id==answer.id && edited.threads[0].turns[0].a.contains("Edited"))
        precondition(edited.changeToken != stable.changeToken && edited.changeToken==lib.scan().changeToken)
        var limited=edited
        limited.limited=true
        precondition(limited.changeToken != edited.changeToken)
        let payload=try JSONEncoder().encode(edited)
        precondition(!String(decoding:payload,as:UTF8.self).contains("generation"))
        print("PASS: user/final pairing, skipped logs, excluded agents, redaction, artifact filters, partial UTF-8, refresh, stable IDs, replacement, change detection.")
    }
}
