# Lingonberry TestFlight

## App Store Connect record

| Field | Value |
| --- | --- |
| App name | Lingonberry |
| Platform | iOS |
| Bundle ID | `com.somnio.lingonberry` |
| Suggested SKU | `lingonberry-ios` |
| Version | 1.0.2 |
| Build | 54 |

Register the explicit bundle ID with the Apple Developer team, then create the matching App Store Connect app record. If a Lingonberry record exists with the old ID, check whether a build has been uploaded before changing that record. Apple requires a new record if the old bundle ID already has an upload.

The old development install (`com.somnio.learnlanguage`) has its own data. Keep it installed if you need that progress. The new build can be installed alongside it.

## Archive and upload

From the repository root, use the pinned toolchain and run:

```sh
npm ci --prefix mobile
npm run sync --prefix mobile
open mobile/ios/App/App.xcodeproj
```

In Xcode, select the paid Apple Developer Program team in Signing & Capabilities. Choose the **App** scheme and a generic iOS device destination. Use **Product → Archive** with the Release configuration. In Organizer, choose **Validate App**, then **Distribute App → TestFlight & App Store** when ready to upload. This distribution option allows the build to be used for beta testing and later App Review. Choose **TestFlight Internal Only** when a build is for internal testing only.

In App Store Connect, open **TestFlight** after processing, add the build to an internal testing group and confirm it installs on iPhone and iPad. For external testing, complete Test Information and submit the first build to TestFlight App Review.

## Tester notes

> Lingonberry lets you study installed language packs offline. On a fresh install, open Settings → Language Packages, choose a study language and download a pack with your preferred explanation language. Return to Study and try Word List, Flashcards, Meaning Quiz and Cloze. After the download finishes, reopen the app without a network connection and confirm that study still works. For content corrections or bugs, use Settings → Send Bug Report. The app does not require a Lingonberry account.

## Privacy and support pages

- [Privacy Policy](../web/privacy.html) and [Help and Support](../web/support.html) are bundled and open in Settings in both interface languages.
- Publish those two pages and `web/info-pages.css` together on the approved public HTTPS host before using their public URLs in App Store Connect. Verify the public pages are accessible without signing in, and that the Google Forms contact link works.
- Confirm the support-report retention and deletion practices described in the policy. Fill in App Privacy from the shipping build and actual third-party behaviour. TestFlight feedback and the optional Google Forms bug reports are distinct paths.

See [Apple's distribution guide](https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases/) and [TestFlight test information](https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-test-information/).
