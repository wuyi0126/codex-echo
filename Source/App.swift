import Cocoa
import WebKit
import Carbon.HIToolbox
import UniformTypeIdentifiers

final class WindowGrip: NSView {
    override var mouseDownCanMoveWindow:Bool {true}
    override func mouseDown(with event:NSEvent) {
        if event.clickCount == 2 {window?.performZoom(nil)}
        else {window?.performDrag(with:event)}
    }
}
final class EchoView: WKWebView {
    override func willOpenMenu(_ menu:NSMenu,with event:NSEvent) {
        menu.items.removeAll { item in
            !["copy:","paste:","cut:","selectAll:"].contains(item.action.map(NSStringFromSelector) ?? "")
        }
    }
}
@main final class Echo: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate, NSWindowDelegate {
    static var current: Echo!
    static func main() {
        let app = NSApplication.shared
        current = Echo()
        app.delegate = current
        #if VERIFY
        app.setActivationPolicy(.prohibited)
        #else
        app.setActivationPolicy(.regular)
        #endif
        app.run()
    }
    var window: NSWindow!
    var web: EchoView!
    var button: NSStatusItem?
    var hotkey: EventHotKeyRef?
    var eventHandler: EventHandlerRef?
    let defaults = UserDefaults.standard
    let library = Library()
    let worker = DispatchQueue(label:"app.codexecho.reader",qos:.userInitiated)
    var busy = false
    var lastLookup = Date.distantPast
    var canCall = false
    var files = [String:Asset]()
    var conversations = Set<String>()
    var lastSignature = ""
    var url: URL {Bundle.main.resourceURL!.appendingPathComponent("Web/index.html")}

    func applicationDidFinishLaunching(_ note:Notification) {
        makeMenus()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.userContentController.add(self,name:"echo")
        web = EchoView(frame:.zero,configuration:config)
        web.navigationDelegate = self
        web.underPageBackgroundColor = NSColor(calibratedWhite:0.99,alpha:1)
        let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width:1440,height:900)
        let frame = NSRect(x:0,y:0,width:min(1250,screen.width-44),height:min(828,screen.height-32))
        window = NSWindow(contentRect:frame,styleMask:[.titled,.closable,.resizable,.miniaturizable,.fullSizeContentView],backing:.buffered,defer:false)
        window.title = "回声"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.isReleasedWhenClosed = false
        window.contentMinSize = NSSize(width:min(972,frame.width),height:min(620,frame.height))
        window.backgroundColor = NSColor(red:0.99,green:0.985,blue:0.965,alpha:1)
        window.delegate = self
        let host = window.contentView!
        let grip = WindowGrip(frame:NSRect(x:0,y:host.bounds.height-30,width:host.bounds.width,height:30))
        grip.autoresizingMask = [.width,.minYMargin]
        web.frame = host.bounds
        web.autoresizingMask = [.width,.height]
        host.addSubview(web)
        host.addSubview(grip)
        window.center()
        #if !VERIFY
        window.setFrameAutosaveName("EchoDesk1")
        statusButton()
        setupHotkey(!defaults.bool(forKey:"disabledShortcut"))
        #endif
        web.loadFileURL(url,allowingReadAccessTo:url.deletingLastPathComponent())
        #if VERIFY
        window.setContentSize(NSSize(width:1250,height:828))
        Timer.scheduledTimer(withTimeInterval:40,repeats:false) { _ in print("CHECK TIMEOUT"); exit(5) }
        #else
        showWindow()
        #endif
        Timer.scheduledTimer(withTimeInterval:60,repeats:true) {[weak self] _ in
            guard let self, self.window.isVisible,self.canCall,Date().timeIntervalSince(self.lastLookup)>48 else {return}
            self.rescan()
        }
    }
    func makeMenus() {
        let main = NSMenu()
        func menu(_ title:String)->NSMenu {
            let item = main.addItem(withTitle:title,action:nil,keyEquivalent:"")
            let m = NSMenu(title:title); item.submenu = m
            return m
        }
        let app = menu("回声")
        app.addItem(withTitle:"关于回声",action:#selector(help),keyEquivalent:"")
        app.addItem(withTitle:"设置…",action:#selector(help),keyEquivalent:",")
        app.addItem(.separator())
        app.addItem(withTitle:"隐藏回声",action:#selector(NSApplication.hide(_:)),keyEquivalent:"h")
        app.addItem(withTitle:"退出回声",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        let edit = menu("编辑")
        for (name,sel,key) in [("撤销","undo:","z"),("重做","redo:","Z"),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")] {
            edit.addItem(withTitle:name,action:Selector(sel),keyEquivalent:key)
        }
        let view = menu("显示")
        view.addItem(withTitle:"快速搜索",action:#selector(search),keyEquivalent:"k")
        view.addItem(withTitle:"刷新本机索引",action:#selector(refresh),keyEquivalent:"r")
        view.addItem(withTitle:"回到工作台",action:#selector(home),keyEquivalent:"1")
        view.addItem(withTitle:"接力单",action:#selector(relay),keyEquivalent:"j")
        view.addItem(.separator())
        view.addItem(withTitle:"放大字号",action:#selector(zoomIn),keyEquivalent:"=")
        view.addItem(withTitle:"缩小字号",action:#selector(zoomOut),keyEquivalent:"-")
        view.addItem(withTitle:"实际大小",action:#selector(reset),keyEquivalent:"0")
        let w = menu("窗口")
        w.addItem(withTitle:"最小化",action:#selector(NSWindow.performMiniaturize(_:)),keyEquivalent:"m")
        w.addItem(withTitle:"关闭窗口",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        w.addItem(withTitle:"显示回声",action:#selector(search),keyEquivalent:"")
        NSApp.windowsMenu = w
        NSApp.mainMenu = main
    }
    func statusButton() {
        let s = NSStatusBar.system.statusItem(withLength:NSStatusItem.squareLength)
        button = s
        let mark = NSImage(size:NSSize(width:19,height:19),flipped:false) {_ in
            NSColor.black.setStroke()
            for (i,h) in [3,8,14,8,3].enumerated() {
                let path = NSBezierPath()
                let x = CGFloat(i)*3.6+2.3
                path.move(to:NSPoint(x:x,y:9.5-CGFloat(h)*0.5))
                path.line(to:NSPoint(x:x,y:9.5+CGFloat(h)*0.5))
                path.lineWidth = 2.15; path.lineCapStyle = .round; path.stroke()
            }
            return true
        }
        mark.isTemplate = true
        s.button?.image = mark
        s.button?.toolTip = "回声 · 搜索本机对话与文件"
        s.button?.target = self
        s.button?.action = #selector(toggle)
    }
    func setupHotkey(_ enabled:Bool) {
        if let h = hotkey {UnregisterEventHotKey(h); hotkey = nil}
        if enabled {
            if eventHandler == nil {
                var ev = EventTypeSpec(eventClass:OSType(kEventClassKeyboard),eventKind:UInt32(kEventHotKeyPressed))
                InstallEventHandler(GetApplicationEventTarget(),{ _,_,_ in
                    DispatchQueue.main.async {Echo.current.toggle()}
                    return noErr
                },1,&ev,nil,&eventHandler)
            }
            let id = EventHotKeyID(signature:0x4543484f,id:1)
            RegisterEventHotKey(UInt32(kVK_ANSI_J),UInt32(cmdKey|optionKey),id,GetApplicationEventTarget(),0,&hotkey)
        }
    }
    @objc func toggle() {
        if window.isKeyWindow && window.isVisible {NSApp.hide(nil)}
        else {search()}
    }
    func showWindow() {
        if window.isMiniaturized {window.deminiaturize(nil)}
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        if canCall && Date().timeIntervalSince(lastLookup)>8 {rescan()}
    }
    func applicationShouldHandleReopen(_ sender:NSApplication,hasVisibleWindows flag:Bool) -> Bool {showWindow();return true}
    func applicationDidBecomeActive(_ notification: Notification) {
        if canCall && Date().timeIntervalSince(lastLookup)>12 {rescan()}
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication)->Bool {false}
    func applicationWillTerminate(_ notification:Notification) {
        if let h = hotkey {UnregisterEventHotKey(h)}
        if let e = eventHandler {RemoveEventHandler(e)}
    }
    func command(_ name:String) {showWindow();emit(name)}
    @objc func search() {command("search")}
    @objc func home() {command("home")}
    @objc func relay() {command("relay")}
    @objc func help() {command("settings")}
    @objc func refresh() {rescan(manual:true)}
    @objc func zoomIn() {emit("font",1)}
    @objc func zoomOut() {emit("font",-1)}
    @objc func reset() {emit("font",0)}

    func emit(_ event:String, _ payload:Any = "") {
        guard canCall else {return}
        web.callAsyncJavaScript("window.receive(event,payload)",arguments:["event":event,"payload":payload],in:nil,in:.page) { result in
            if case let .failure(error) = result {NSLog("Echo view event %@: %@",event,error.localizedDescription)}
        }
    }
    func rescan(manual:Bool = false) {
        guard canCall,!busy else {return}
        busy = true
        if manual {emit("scanning")}
        worker.async { [self] in
            #if VERIFY
            // The verification process receives its synthetic catalog from Tests/Interface.js.
            let catalog = Catalog()
            #else
            let catalog = library.scan()
            #endif
            let files = Dictionary(catalog.files.map {($0.id,$0)},uniquingKeysWith:{a,_ in a})
            let ids = Set(catalog.threads.map(\.id))
            let stamp = catalog.threads.map{$0.title + ($0.turns.last?.id ?? "") + String($0.turns.count)}
                + catalog.files.map{$0.id + String($0.time) + String($0.size)}
            let signature = digest(stamp.joined(separator:"|")+String(catalog.errors))
            let json:String? = lastSignature == signature ? nil : (try? JSONEncoder().encode(catalog)).map {String(decoding:$0,as:UTF8.self)}
            DispatchQueue.main.async { [self] in
                self.files = files; conversations = ids; lastLookup = Date(); busy = false
                if let json {emit("data",json); lastSignature = signature}
                emit("refreshed",manual)
                #if VERIFY
                if json != nil {self.runCheck()}
                #endif
            }
        }
    }
    func webView(_ webView:WKWebView,decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url?.standardizedFileURL == url.standardizedFileURL && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        canCall = false
        lastSignature = ""
        webView.reload()
    }
    func userContentController(_ userContentController:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame,message.webView == web,
              let obj = message.body as? [String:Any], let op = obj["op"] as? String else {return}
        let val = obj["value"] as? String ?? ""
        switch op {
        #if VERIFY
        case "shot":
            guard ProcessInfo.processInfo.environment["ECHO_CAPTURE_FIXTURES"] == "1" else {return}
            guard ["home","search","brief","small","answer"].contains(val) else {return}
            let config = WKSnapshotConfiguration()
            config.snapshotWidth = 1250
            web.takeSnapshot(with:config){img,_ in
                if let tiff = img?.tiffRepresentation, let png = NSBitmapImageRep(data:tiff)?.representation(using:.png,properties:[:]){
                    try? png.write(to:URL(fileURLWithPath:".build/"+val+".png"))
                }
            }
        case "small":
            window.setContentSize(NSSize(width:972,height:645))
        #endif
        case "ready":
            canCall = true
            #if VERIFY
            emit("preferences","{}")
            #else
            emit("preferences",defaults.string(forKey:"marks") ?? "{}")
            #endif
            emit("shortcut",hotkey != nil)
            rescan()
        case "refresh": refresh()
        case "shortcut":
            #if !VERIFY
            defaults.set(val != "on",forKey:"disabledShortcut"); setupHotkey(val == "on")
            #endif
            emit("shortcut",hotkey != nil)
        case "prefs":
            #if !VERIFY
            if val.utf8.count < 1500000 {defaults.set(val,forKey:"marks")}
            #endif
        case "copy":
            #if !VERIFY
            let board = NSPasteboard.general
            board.prepareForNewContents(with:.currentHostOnly)
            emit("toast",board.setString(val,forType:.string) ? "已复制到剪贴板" : "复制失败")
            #endif
        case "export":
            let panel = NSSavePanel()
            panel.allowedContentTypes = [UTType(filenameExtension:"md") ?? .plainText]
            panel.nameFieldStringValue = "回声-接力单.md"
            panel.beginSheetModal(for:window) { [weak self] result in
                guard result == .OK, let target = panel.url else {return}
                do {try val.write(to:target,atomically:true,encoding:.utf8); self?.emit("toast","接力单已保存")}
                catch {self?.emit("toast","保存失败，请检查写入权限")}
            }
        case "open","reveal":
            guard let f = files[val] else {return}
            let u = URL(fileURLWithPath:f.path)
            guard u.resolvingSymlinksInPath().path == u.path, FileManager.default.fileExists(atPath:u.path) else {
                emit("toast","文件已移走，请刷新索引");return
            }
            let allowed = ["pdf","html","htm","md","txt","docx","xlsx","pptx","csv","tsv","json","png","jpg","jpeg","webp","mp4","mov","mp3","m4a","wav","folder","key","numbers","pages","epub"]
            if op == "open" && allowed.contains(f.ext) {
                if !NSWorkspace.shared.open(u) {NSWorkspace.shared.activateFileViewerSelecting([u])}
            } else {NSWorkspace.shared.activateFileViewerSelecting([u])}
        case "resume":
            if conversations.contains(val), let link = URL(string:"codex://threads/"+val) {
                if !NSWorkspace.shared.open(link) {emit("toast","没有找到可打开原对话的应用")}
            }
        default: break
        }
    }
    #if VERIFY
    func runCheck() {
        guard let test = try? String(contentsOf:URL(fileURLWithPath:"Source/Tests/Interface.js"),encoding:.utf8) else {exit(2)}
        web.callAsyncJavaScript(test,arguments:[:],in:nil,in:.page) { result in
            switch result {
            case let .failure(e):print("ERROR",e as NSError,(e as NSError).userInfo);exit(1)
            case let .success(r):print("UI checks:", r);exit(0)
            }
        }
    }
    #endif
}
