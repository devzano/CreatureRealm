//client/lib/adHelper.ts
let initialized = false;

export const initGoogleADs = async () => {
  if (!initialized) {
    initialized = true;
    try {
      const { default: mobileAds } = await import('react-native-google-mobile-ads');

      await mobileAds().setRequestConfiguration({
        testDeviceIdentifiers: [
          '9279d05aaca0f38b5740572b17ae0ace', // iPhone 15
        ],
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
      });

      mobileAds().initialize();
    } catch {
      initialized = false;
    }
  }
};