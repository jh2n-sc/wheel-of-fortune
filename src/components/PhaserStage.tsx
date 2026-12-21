import React, { useEffect, useImperativeHandle, useRef } from 'react';
import Phaser from 'phaser';
import {
  ClassroomWheelScene,
  STAGE_RENDER_SCALE,
  StageStatePayload,
  StageViewMode,
} from '../phaser/ClassroomWheelScene';
import { WheelWedgeConfig } from '../types/gamePack';

export interface PhaserStageHandle {
  triggerSpin: () => void;
  swingToLetters: () => void;
  swingToWheel: (immediate?: boolean) => void;
  getStageViewMode: () => StageViewMode;
  showCallout: (headline: string, subline: string, bgHex?: string, textHex?: string) => void;
  celebrateMascot: (big?: boolean) => void;
  sympathizeMascot: () => void;
  launchVictoryConfetti: () => void;
}

export interface PhaserStageProps {
  stageState: StageStatePayload;
  onSpinComplete: (wedge: WheelWedgeConfig) => void;
  onWheelHubClick: () => void;
  onLetterClick: (letter: string) => void;
  onTeamPodiumClick: (teamIndex: number) => void;
  onNextRoundClick: () => void;
  onToggleStageViewClick: () => void;
  onStageViewModeChange: (mode: StageViewMode) => void;
}

export const PhaserStage = React.forwardRef<PhaserStageHandle, PhaserStageProps>(
  (
    {
      stageState,
      onSpinComplete,
      onWheelHubClick,
      onLetterClick,
      onTeamPodiumClick,
      onNextRoundClick,
      onToggleStageViewClick,
      onStageViewModeChange,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<ClassroomWheelScene | null>(null);
    const gameRef = useRef<Phaser.Game | null>(null);

    const onSpinCompleteRef = useRef(onSpinComplete);
    const onWheelHubClickRef = useRef(onWheelHubClick);
    const onLetterClickRef = useRef(onLetterClick);
    const onTeamPodiumClickRef = useRef(onTeamPodiumClick);
    const onNextRoundClickRef = useRef(onNextRoundClick);
    const onToggleStageViewClickRef = useRef(onToggleStageViewClick);
    const onStageViewModeChangeRef = useRef(onStageViewModeChange);
    const latestStateRef = useRef(stageState);

    onSpinCompleteRef.current = onSpinComplete;
    onWheelHubClickRef.current = onWheelHubClick;
    onLetterClickRef.current = onLetterClick;
    onTeamPodiumClickRef.current = onTeamPodiumClick;
    onNextRoundClickRef.current = onNextRoundClick;
    onToggleStageViewClickRef.current = onToggleStageViewClick;
    onStageViewModeChangeRef.current = onStageViewModeChange;
    latestStateRef.current = stageState;

    useImperativeHandle(ref, () => ({
      triggerSpin: () => sceneRef.current?.triggerSpin(),
      swingToLetters: () => sceneRef.current?.swingToLetters(),
      swingToWheel: (immediate = false) => sceneRef.current?.swingToWheel(immediate),
      getStageViewMode: () => sceneRef.current?.getStageViewMode() ?? 'WHEEL_ACTIVE',
      showCallout: (headline, subline, bgHex, textHex) =>
        sceneRef.current?.showCalloutBanner(headline, subline, bgHex, textHex),
      celebrateMascot: (big) => sceneRef.current?.celebrateMascot(big),
      sympathizeMascot: () => sceneRef.current?.sympathizeMascot(),
      launchVictoryConfetti: () => sceneRef.current?.launchVictoryConfetti(),
    }));

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      const scene = new ClassroomWheelScene({
        onSpinComplete: (wedge) => onSpinCompleteRef.current(wedge),
        onWheelHubClick: () => onWheelHubClickRef.current(),
        onLetterClick: (letter) => onLetterClickRef.current(letter),
        onTeamPodiumClick: (teamIndex) => onTeamPodiumClickRef.current(teamIndex),
        onNextRoundClick: () => onNextRoundClickRef.current(),
        onToggleStageViewClick: () => onToggleStageViewClickRef.current(),
        onStageViewModeChange: (mode) => onStageViewModeChangeRef.current(mode),
        onReady: () => {
          scene.syncState(latestStateRef.current);
        },
      });
      sceneRef.current = scene;

      const canvasWidth = 1280 * STAGE_RENDER_SCALE;
      const canvasHeight = 720 * STAGE_RENDER_SCALE;

      const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: mount,
        width: canvasWidth,
        height: canvasHeight,
        backgroundColor: '#0F172A',
        antialias: true,
        render: {
          antialias: true,
          antialiasGL: true,
          pixelArt: false,
          roundPixels: false,
        },
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
          width: canvasWidth,
          height: canvasHeight,
        },
        scene: [scene],
      });
      gameRef.current = game;

      const handleResize = () => game.scale.refresh();
      window.addEventListener('resize', handleResize);

      return () => {
        window.removeEventListener('resize', handleResize);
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
        className="w-full h-full bg-slate-950 overflow-hidden"
      />
    );
  }
);

PhaserStage.displayName = 'PhaserStage';
