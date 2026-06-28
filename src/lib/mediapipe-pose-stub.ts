// Stub for @mediapipe/pose. We only use MoveNet via @tensorflow-models/pose-detection,
// but its ESM bundle imports `Pose` from @mediapipe/pose, which ships as UMD and
// breaks rolldown's named-export check. Aliased in vite.config.ts.
export class Pose {
  constructor(..._args: unknown[]) {}
  setOptions(..._args: unknown[]) {}
  onResults(..._args: unknown[]) {}
  send(..._args: unknown[]) {}
  close() {}
}
export default { Pose };
