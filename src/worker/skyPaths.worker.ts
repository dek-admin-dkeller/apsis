/**
 * Satellite paths in the sky view: the streaks behind every satellite above the horizon,
 * worked out here so the main thread only draws them (features/skyPaths.ts asks a few times a
 * second; the maths is in data/skyPaths.ts). Started when the sky view opens with the switch on,
 * idle while it is not asked, and ended a minute after the sky view closes.
 *
 *   init    the catalogue's elements (once per catalogue)
 *   trails  the clock, the ground station and the filters → every streak, as typed arrays
 *           TRANSFERRED to the main thread (positions in the Earth's own frame)
 */

import { TrailBuilder, type TrailInit, type TrailReply, type TrailRequest } from '../data/skyPaths.ts';

const builder = new TrailBuilder();

self.onmessage = (event: MessageEvent<TrailInit | TrailRequest>) => {
  const message = event.data;
  if (message.type === 'init') {
    builder.load(message.records);
    return;
  }
  const reply: TrailReply = builder.build(message);
  (self as unknown as Worker).postMessage(reply, [reply.objects.buffer, reply.counts.buffer, reply.positions.buffer, reply.info.buffer]);
};
