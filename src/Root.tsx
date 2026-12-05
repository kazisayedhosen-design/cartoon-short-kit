import React from "react";
import { Composition } from "remotion";
import { BridgeShort, BRIDGE_FRAMES } from "./videos/bridge/Bridge";

import { HornetOvenShort, HORNET_OVEN_FRAMES } from "./videos/hornet-oven/HornetOven";

import { LemonRobberShort, LEMON_ROBBER_FRAMES } from "./videos/lemon-robber/LemonRobber";

export const RemotionRoot: React.FC = () => {
  return (
    <>
    <Composition
      id="BridgeShort"
      component={BridgeShort}
      durationInFrames={BRIDGE_FRAMES}
      fps={30}
      width={1080}
      height={1920}
    />
      <Composition
        id="HornetOvenShort"
        component={HornetOvenShort}
        durationInFrames={HORNET_OVEN_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="LemonRobberShort"
        component={LemonRobberShort}
        durationInFrames={LEMON_ROBBER_FRAMES}
        fps={30}
        width={1080}
        height={1920}
      />

    </>
  );
};
