import UIKit
import NativeShell

final class ReaderController: UIViewController {
    private let reader = NshAppView()

    init(feed: String, symbol: String) {
        super.init(nibName: nil, bundle: nil)
        reader.params = ["feedTab": feed]
        tabBarItem = UITabBarItem(title: feed, image: UIImage(systemName: symbol), tag: 0)
    }

    required init?(coder: NSCoder) { return nil }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        view.addSubview(reader)
        guard let bundle = Bundle.main.url(forResource: "bundle", withExtension: "nshc", subdirectory: "nsh") else { return }
        do {
            try reader.loadBundle(at: bundle)
        } catch {
            NSLog("Cannot load reader: %@", String(describing: error))
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        var frame = view.safeAreaLayoutGuide.layoutFrame
        if #available(iOS 26.0, *), let tabs = tabBarController {
            let guide = tabs.contentLayoutGuide
            let visible = view.convert(guide.layoutFrame, from: guide.owningView)
            frame = frame.intersection(visible)
        }
        if !frame.isEmpty { reader.frame = frame }
    }

    func open(_ url: URL) {
        reader.openURL(url)
    }
}

final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        configurationForConnecting session: UISceneSession,
        options: UIScene.ConnectionOptions
    ) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: nil, sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    private let tabs = UITabBarController()
    private let feeds = [("Top", "house.fill"), ("New", "clock"), ("Best", "star.fill"),
                         ("Ask", "questionmark.circle"), ("Search", "magnifyingglass")]

    private func open(_ url: URL) {
        let path = (url.host ?? "") + url.path
        if let index = feeds.firstIndex(where: { $0.0.lowercased() == path.trimmingCharacters(in: CharacterSet(charactersIn: "/")).lowercased() }) {
            tabs.selectedIndex = index
        } else if path.isEmpty {
            tabs.selectedIndex = 0
        }
        guard let controller = tabs.selectedViewController as? ReaderController else { return }
        controller.loadViewIfNeeded()
        controller.open(url)
    }

    func scene(
        _ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        tabs.viewControllers = feeds.map { ReaderController(feed: $0.0, symbol: $0.1) }
        window.rootViewController = tabs
        window.makeKeyAndVisible()
        self.window = window
        for context in connectionOptions.urlContexts { open(context.url) }
        for activity in connectionOptions.userActivities { continueActivity(activity) }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts { open(context.url) }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        continueActivity(userActivity)
    }

    private func continueActivity(_ activity: NSUserActivity) {
        let handedOff = (activity.userInfo?["url"] as? String).flatMap { URL(string: $0) }
        if let url = activity.webpageURL ?? handedOff { open(url) }
    }
}

UIApplicationMain(CommandLine.argc, CommandLine.unsafeArgv, nil, NSStringFromClass(AppDelegate.self))
