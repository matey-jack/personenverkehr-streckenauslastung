# RINF

What we know about the infrastructure data beyond its terms, which are in the [RINF visual glossary](rinf-glossary.html).
The numbers are for the German section tracks that are valid from 2027; there are 18,335 of them.

## Maximum speed

`maximumPermittedSpeed` is the highest speed in a line section, not one that applies throughout. For example, it is
110 km/h for the Geislinger Steige (line 4700, Geislingen – Amstetten), where the tightest curve has a radius of 278 m and
allows only about 85 km/h. Travel times calculated from it are too short on winding lines.

Maybe we can calculate the actual speed limits from the curve radii. The highest speed in a curve, in km/h, follows from
its radius `r` in m, and the cant and the cant deficiency in mm:

    v = √(r · (cant + cant deficiency) / 11.8)

- With a cant of 160 mm and a cant deficiency of 150 mm, which are about the highest usual values, about 2,500 tracks
  have a curve that is too tight for their maximum speed.
- RINF has only the smallest radius of a track (`minimumHorizontalRadius`), not where the curve is or how long. So this
  gives the lowest speed in the line section, but not for which part of it.
- RINF doesn't have the cant. It does have `cantDeficiency`, but that is 0 for 2,571 tracks.

## Properties we leave out

RINF has about 70 properties for a section track. We extract only those that help with pathing, travel times or the distance
between trains. The others are:

**The same value everywhere, or nearly so:**
- Track: `wheelSetGauge`, `railInclination`, `temperatureRange`, `hasSevereWeatherConditions`, `tsiSwitchCrossing`, and
  `hasBallast` and `hasLevelCrossings`, which are false everywhere and thus can't be right
- Vehicles: `minimumWheelDiameter`, `maximumTrainDeceleration`, `magneticBraking`
- Contact line: `energySupplySystem` (only 17 tracks have another one than 15 kV 16.7 Hz), `permittedContactForce`,
  `minimumContactWireHeight`, `maximumContactWireHeight`, `otherPantographHead`, `tsiPantographHead`,
  `contactStripMaterial`
- Radio: `gsmRVersion`, `gsmRActiveMobiles`, `gsmROptionalFunctions`, `gsmrNetworkCoverage`, `usesGroup555`,
  `publicNetworkRoaming`, `publicNetworkRoamingDetails`, `dataRadioCompatible`, `legacyRadioSystem`,
  `switchRadioSystem`
- ETCS: `etcsInfill`, `etcsDegradedSituation`, `hasETCSRestrictionsConditions`, `hasEtcsNationalPacket44`,
  `gprsForETCS`, `safeConsistLengthInformationNecessary`
- `specificInformation`

**Duplicates of another property:**
- `trackId`: says the same as `trackDirection`
- `loadCapabilitySpeed`: differs from `maximumPermittedSpeed` for only 16 tracks
- `profileNumberSwapBodies`: has the same numbers as `profileNumberSemiTrailers`

**Not relevant for our questions about passenger traffic:**
- Electric current: `maxTrainCurrent`, `maxCurrentStandstillPantograph`, `currentLimitationRequired`,
  `conditionalRegenerativeBrake`, `hasPhaseSeparation`, `hasSystemSeparation`, `automaticDroppingDeviceRequired`
- Loads and profiles: `loadCapabilityLineCategory`, `gaugingProfile`, `profileNumberSemiTrailers`
- European corridors: `tenClassification`, `tentNetworkLevel`, `typeOfTraffic`, `freightCorridor`
- Equipment: `trainDetectionSystemType`, `trainDetectionSystemSpecificCheck`, `hasTSITrainDetection`,
  `hasHotAxleBoxDetector`, `switchProtectControlWarning`, `gsmRNoCoverage`, `etcsBaseline`, `etcsMVersion`,
  `etcsSystemCompatibility`
- Other: `cantDeficiency`, `maximumAltitude`, `eddyCurrentBraking`, `isQuietRoute` (noise protection),
  `localRulesOrRestrictions`, `documentUrl`, `verificationINF`, `verificationENE`, `verificationCCS`
