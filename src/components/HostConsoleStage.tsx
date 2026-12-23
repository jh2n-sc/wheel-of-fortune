import React, { useEffect, useImperativeHandle, useRef } from 'react';
import Phaser from 'phaser';
import { STAGE_RENDER_SCALE } from '../phaser/ClassroomWheelScene';
import { HostConsoleScene } from '../phaser/HostConsoleScene';
import type {
  HostConsoleCallbacks,
  HostConsoleState,
} from '../phaser/HostConsoleScene';
import type { HostMenuLoadNotice } from '../phaser/HostMenuOverlay';
import { computeAdaptiveRenderScale } from '../phaser/uiKit';
import type { StageThemeId } from '../types/gamePack';

export type { HostConsoleCallbacks, HostConsoleState } from '../phaser/HostConsoleScene';

export interface HostConsoleStageHandle {
  setDraggingJson: (dragging: boolean) => void;
  showToast: (notice: HostMenuLoadNotice | null) => void;
}

export interface HostConsoleStageProps {
  consoleState: HostConsoleState;
  callbacks: HostConsoleCallbacks;
  compact?: boolean;
}

export const HostConsoleStage = React.forwardRef<HostConsoleStageHandle, HostConsoleStageProps>(
  ({ consoleState, callbacks, compact = false }, ref) => {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<HostConsoleScene | null>(null);
    const gameRef = useRef<Phaser.Game | null>(null);

    const callbacksRef = useRef(callbacks);
    const latestStateRef = useRef(consoleState);

    // Refs are synced after commit instead of during render: React 19 can run a
    // render pass without committing it, and the scene callbacks must always
    // read the props of the render that actually reached the screen.
    useEffect(() => {
      callbacksRef.current = callbacks;
      latestStateRef.current = consoleState;
    });

    useImperativeHandle(ref, () => ({
      setDraggingJson: (dragging) => sceneRef.current?.setDraggingJson(dragging),
      showToast: (notice) => sceneRef.current?.showToast(notice),
    }));

    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      let cancelled = false;
      // The scene camera zooms by STAGE_RENDER_SCALE, so the backing store must
      // keep that exact geometry. Only the GPU smoothing budget adapts to the
      // device, which is what antialiasGL controls.
      const antialiasGL = computeAdaptiveRenderScale(STAGE_RENDER_SCALE) > 1.25;

      const scene = new HostConsoleScene(
        {
          onTriggerSpin: () => callbacksRef.current.onTriggerSpin(),
          onPickLetter: (letter) => callbacksRef.current.onPickLetter(letter),
          onAwardSolve: () => callbacksRef.current.onAwardSolve(),
          onIncorrectGuess: () => callbacksRef.current.onIncorrectGuess(),
          onRevealHintLetter: () => callbacksRef.current.onRevealHintLetter(),
          onRevealAnswer: () => callbacksRef.current.onRevealAnswer(),
          onToggleClue: () => callbacksRef.current.onToggleClue(),
          onToggleStageView: () => callbacksRef.current.onToggleStageView(),
          onPreviousRound: () => callbacksRef.current.onPreviousRound(),
          onNextRound: () => callbacksRef.current.onNextRound(),
          onSelectTheme: (theme: StageThemeId) => callbacksRef.current.onSelectTheme(theme),
          onSelectTeam: (teamIndex) => callbacksRef.current.onSelectTeam(teamIndex),
          onAdjustTeamScore: (teamIndex, delta) =>
            callbacksRef.current.onAdjustTeamScore(teamIndex, delta),
          onResetScores: () => callbacksRef.current.onResetScores(),
          onToggleRequireSpin: () => callbacksRef.current.onToggleRequireSpin(),
          onToggleFreeVowels: () => callbacksRef.current.onToggleFreeVowels?.(),
          onToggleSound: () => callbacksRef.current.onToggleSound(),
          onToggleSplitScreen: () => callbacksRef.current.onToggleSplitScreen(),
          onOpenTvTab: () => callbacksRef.current.onOpenTvTab(),
          onCopyTvUrl: () => callbacksRef.current.onCopyTvUrl(),
          onOpenJsonPicker: () => callbacksRef.current.onOpenJsonPicker(),
          onBackToCreate: () => callbacksRef.current.onBackToCreate(),
          onReady: () => {
            if (cancelled) return;
            scene.syncState(latestStateRef.current);
            callbacksRef.current.onReady?.();
          },
        },
        compact
      );
      sceneRef.current = scene;

      const logicalW = compact ? 620 : 1280;
      const logicalH = compact ? 820 : 720;
      const canvasWidth = logicalW * STAGE_RENDER_SCALE;
      const canvasHeight = logicalH * STAGE_RENDER_SCALE;

      const game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: mount,
        width: canvasWidth,
        height: canvasHeight,
        backgroundColor: '#0B1222',
        render: {
          antialias: true,
          antialiasGL,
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

      // Phaser only creates the canvas once it boots, so this can be undefined
      // for a frame when the engine defers boot to DOMContentLoaded.
      const canvas: HTMLCanvasElement | undefined = game.canvas;
      // Browsers only rebuild a lost WebGL context when the event is cancelled;
      // without preventDefault the console stays a silent black rectangle.
      const handleContextLost = (event: Event) => {
        event.preventDefault();
      };
      const handleContextRestored = () => {
        if (cancelled) return;
        game.scale.refresh();
      };
      canvas?.addEventListener('webglcontextlost', handleContextLost, false);
      canvas?.addEventListener('webglcontextrestored', handleContextRestored, false);

      const handleResize = () => game.scale.refresh();
      window.addEventListener('resize', handleResize);

      return () => {
        cancelled = true;
        window.removeEventListener('resize', handleResize);
        canvas?.removeEventListener('webglcontextlost', handleContextLost, false);
        canvas?.removeEventListener('webglcontextrestored', handleContextRestored, false);
        sceneRef.current = null;
        game.destroy(true);
        gameRef.current = null;
      };
    }, [compact]);

    useEffect(() => {
      sceneRef.current?.syncState(consoleState);
    }, [consoleState]);

    return <div ref={mountRef} className="w-full h-full bg-slate-950 overflow-hidden" />;
  }
);

HostConsoleStage.displayName = 'HostConsoleStage';
