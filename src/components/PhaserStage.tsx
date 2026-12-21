import React, { useEffect, useImperativeHandle, useRef } from 'react';
import Phaser from 'phaser';
import {
  ClassroomWheelScene,
  StageStatePayload,
} from '../phaser/ClassroomWheelScene';
import { WheelWedgeConfig } from '../types/gamePack';

export interface PhaserStageHandle {
  triggerSpin: () => void;
  showCallout: (headline: string, subline: string, bgHex?: string, textHex?: string) => void;
  celebrateMascot: (big?: boolean) => void;
  sympathizeMascot: () => void;
  launchVictoryConfetti: () => void;
}

interface PhaserStageProps {
  stageState: StageStatePayload;
  onSpinComplete: (wedge: WheelWedgeConfig) => void;
  onWheelHubClick: () => void;
}

export const PhaserStage = React.forwardRef<PhaserStageHandle, PhaserStageProps>(
  ({ stageState, onSpinComplete, onWheelHubClick }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<ClassroomWheelScene | null>(null);
    const gameRef = useRef<Phaser.Game | null>(null);

    const onSpinCompleteRef = useRef(onSpinComplete);
    const onWheelHubClickRef = useRef(onWheelHubClick);
    const latestStateRef = useRef(stageState);

    onSpinCompleteRef.current = onSpinComplete;
    onWheelHubClickRef.current = onWheelHubClick;
    latestStateRef.current = stageState;

    useImperativeHandle(ref, () => ({
      triggerSpin: () => sceneRef.current?.triggerSpin(),
      showCallout: (headline, subline, bgHex, textHex) =>
        sceneRef.current?.showCalloutBanner(headline, subline, bgHex, textHex),
      celebrateMascot: (big) => sceneRef.current?.celebrateMascot(big),
      sympathizeMascot: () => sceneRef.current?.sympathizeMascot(),
      launchVictoryConfetti: () => sceneRef.current?.launchVictoryConfetti(),
    }));

    useEffect(() => {
      if (!mountRef.current) return;

      const scene = new ClassroomWheelScene({
        onSpinComplete: (wedge) => onSpinCompleteRef.current(wedge),
        onWheelHubClick: () => onWheelHubClickRef.current(),
        onReady: () => {
          scene.syncState(latestStateRef.current);
        },
      });
      sceneRef.current = scene;

      const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: mountRef.current,
        width: 1280,
        height: 720,
        backgroundColor: '#0F172A',
        antialias: true,
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
          width: 1280,
          height: 720,
        },
        scene: [scene],
      });
      gameRef.current = game;

      return () => {
        sceneRef.current = null;
        game.destroy(true);
        gameRef.current = null;
      };
    }, []);

    useEffect(() => {
      sceneRef.current?.syncState(stageState);
    }, [stageState]);

    return (
      <div
        ref={mountRef}
        className="w-full aspect-video rounded-xl overflow-hidden bg-slate-950 shadow-[0_20px_50px_rgba(15,23,42,0.55)] border-2 border-slate-800"
      />
    );
  }
);

PhaserStage.displayName = 'PhaserStage';
