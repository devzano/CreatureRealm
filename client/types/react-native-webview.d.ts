// TypeScript 6 + react-native-webview v14: the package's "react-native" module
// condition resolves to a dummy FunctionComponent, but the real iOS/Android
// implementations use forwardRef. This declaration patches the exported types.
declare module "react-native-webview" {
  import React from "react";
  export * from "react-native-webview/lib/WebViewTypes";
  export type { WebViewProps } from "react-native-webview/lib/WebView";

  export interface WebViewRef {
    reload(): void;
    stopLoading(): void;
    goBack(): void;
    goForward(): void;
    injectJavaScript(js: string): void;
    requestFocus(): void;
    clearCache(includeDiskFiles: boolean): void;
    postMessage(data: string): void;
  }

  export const WebView: React.ForwardRefExoticComponent<
    import("react-native-webview/lib/WebView").WebViewProps &
      React.RefAttributes<WebViewRef>
  >;

  export default WebView;
}
