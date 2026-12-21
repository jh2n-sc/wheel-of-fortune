import React, { useEffect, useImperativeHandle, useRef } from 'react';
import Phaser from 'phaser';
import {
  ClassroomWheelScene,
  STAGE_RENDER_SCALE,
  StageStatePayload,
  StageViewMode,
} from '../phaser/ClassroomWheelScene';
import {
  HostMenuLoadNotice,
  HostMenuOverlayCallbacks,
} from '../phaser/HostMenuOverlay';
import { StageThemeId, WheelWedgeConfig } from '../types/gamePack';

export interface PhaserStageHandle {
  triggerSpin: () => void;
  swingToLetters: () => void;
  swingToWheel: (immediate?: boolean) => void;
  getStageViewMode: () => StageViewMode;
  showCallout: (headline: string, subline: string, bgHex?: string, textHex?: string) => void;
  celebrateMascot: (big?: boolean) => void;
  sympathizeMascot: () => void;
  launchVictoryConfetti: () => void;
  setDraggingJson: (dragging: boolean) => void;
  showToast: (notice: HostMenuLoadNotice | null) => void;
  triggerSympathizeAndDeduct: (
    teamIndex: number,
    penalty: number,
    headline: string,
    subtitle: string
  ) => void;
  showScoreBurst: (teamIndex: number, delta: number) => void;
}

export interface PhaserStageProps {
  stageState: StageStatePayload;
  hideHostMenuButton?: boolean;
  onReady?: () => void;
  onSpinComplete: (wedge: WheelWedgeConfig) => void;
  onWheelHubClick: () => void;
  onLetterClick: (letter: string) => void;
  onTeamPodiumClick: (teamIndex: number) => void;
  onNextRoundClick: () => void;
  onToggleStageViewClick: () => void;
  onStageViewModeChange: (mode: StageViewMode) => void;
  hostMenuCallbacks: HostMenuOverlayCallbacks;
}

export const PhaserStage = React.forwardRef<PhaserStageHandle, PhaserStageProps>(
  (
    {
      stageState,
      hideHostMenuButton = false,
      onReady,
      onSpinComplete,
      onWheelHubClick,
      onLetterClick,
      onTeamPodiumClick,
      onNextRoundClick,
      onToggleStageViewClick,
      onStageViewModeChange,
      hostMenuCallbacks,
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
    const hostMenuCallbacksRef = useRef(hostMenuCallbacks);
    const latestStateRef = useRef(stageState);
    const onReadyRef = useRef(onReady);

    onSpinCompleteRef.current = onSpinComplete;
    onWheelHubClickRef.current = onWheelHubClick;
    onLetterClickRef.current = onLetterClick;
    onTeamPodiumClickRef.current = onTeamPodiumClick;
    onNextRoundClickRef.current = onNextRoundClick;
    onToggleStageViewClickRef.current = onToggleStageViewClick;
    onStageViewModeChangeRef.current = onStageViewModeChange;
    hostMenuCallbacksRef.current = hostMenuCallbacks;
    latestStateRef.current = stageState;
    onReadyRef.current = onReady;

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
      setDraggingJson: (dragging) => sceneRef.current?.setDraggingJson(dragging),
      showToast: (notice) => sceneRef.current?.showToast(notice),
      triggerSympathizeAndDeduct: (teamIndex, penalty, headline, subtitle) =>
        sceneRef.current?.triggerSympathizeAndDeduct(teamIndex, penalty, headline, subtitle),
      showScoreBurst: (teamIndex, delta) =>
        sceneRef.current?.showScoreBurst(teamIndex, delta),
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
        hideHostMenuButton,
        hostMenuCallbacks: {
          onToggleOpen: () => hostMenuCallbacksRef.current.onToggleOpen(),
          onClose: () => hostMenuCallbacksRef.current.onClose(),
          onSelectTheme: (theme: StageThemeId) =>
            hostMenuCallbacksRef.current.onSelectTheme(theme),
          onPreviousRound: () => hostMenuCallbacksRef.current.onPreviousRound(),
          onNextRound: () => hostMenuCallbacksRef.current.onNextRound(),
          onAwardSolve: () => hostMenuCallbacksRef.current.onAwardSolve(),
          onRevealHintLetter: () => hostMenuCallbacksRef.current.onRevealHintLetter(),
          onToggleClue: () => hostMenuCallbacksRef.current.onToggleClue(),
          onToggleStageView: () => hostMenuCallbacksRef.current.onToggleStageView(),
          onSelectTeam: (teamIndex: number) =>
            hostMenuCallbacksRef.current.onSelectTeam(teamIndex),
          onAdjustTeamScore: (teamIndex: number, delta: number) =>
            hostMenuCallbacksRef.current.onAdjustTeamScore(teamIndex, delta),
          onResetScores: () => hostMenuCallbacksRef.current.onResetScores(),
          onToggleRequireSpin: () => hostMenuCallbacksRef.current.onToggleRequireSpin(),
          onToggleFreeVowels: () => hostMenuCallbacksRef.current.onToggleFreeVowels?.(),
          onToggleSound: () => hostMenuCallbacksRef.current.onToggleSound(),
          onToggleFullscreen: () => hostMenuCallbacksRef.current.onToggleFullscreen(),
          onOpenJsonPicker: () => hostMenuCallbacksRef.current.onOpenJsonPicker(),
          onBackToCreate: () => hostMenuCallbacksRef.current.onBackToCreate(),
          onIncorrectGuess: () => hostMenuCallbacksRef.current.onIncorrectGuess?.(),
          onRevealAnswer: () => hostMenuCallbacksRef.current.onRevealAnswer?.(),
          onToggleSplitScreen: () => hostMenuCallbacksRef.current.onToggleSplitScreen?.(),
          onOpenTvTab: () => hostMenuCallbacksRef.current.onOpenTvTab?.(),
          onCopyTvUrl: () => hostMenuCallbacksRef.current.onCopyTvUrl?.(),
        },
        onReady: () => {
          scene.syncState(latestStateRef.current);
          onReadyRef.current?.();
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
    }, [hideHostMenuButton]);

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
