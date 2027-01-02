module.exports = {
  expo: {
    name: "Saarang Practice Hub",
    slug: "saarang-practice-hub",
    version: "1.0.0",
    scheme: "saarang",
    orientation: "portrait",
    icon: "./assets/icon.png",
    userInterfaceStyle: "dark",
    splash: {
      image: "./assets/splash.png",
      backgroundColor: "#0d0d0d",
      resizeMode: "contain"
    },
    assetBundlePatterns: ["**/*"],
    ios: {
      supportsTablet: true,
      bundleIdentifier: "org.saarang.practicehub",
      infoPlist: {
        CFBundleURLTypes: [
          {
            CFBundleURLSchemes: [
              "saarang",
              "com.googleusercontent.apps.576228315050-k5vm4ggu8qn3c2r8h19eerd9b8hp5oqa"
            ]
          }
        ]
      }
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#0d0d0d"
      },
      package: "org.saarang.practicehub",
      googleServicesFile: "./google-services.json",
      permissions: ["POST_NOTIFICATIONS", "RECEIVE_BOOT_COMPLETED", "VIBRATE"]
    },
    web: {
      bundler: "metro"
    },
    plugins: [
      "expo-font",
      "expo-secure-store",
      [
        "@react-native-google-signin/google-signin",
        {
          iosUrlScheme: "com.googleusercontent.apps.576228315050-k5vm4ggu8qn3c2r8h19eerd9b8hp5oqa"
        }
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/notification-icon.png",
          color: "#e8c872",
          sounds: []
        }
      ]
    ],
    extra: {
      eas: {
        projectId: "86417dd8-eb3f-4304-845a-fbbf05781eeb"
      },
      apiBaseUrl: process.env.EXPO_PUBLIC_API_URL || "http://localhost:8001",
      googleWebClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || "",
      googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || "",
      googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || ""
    }
  }
};
