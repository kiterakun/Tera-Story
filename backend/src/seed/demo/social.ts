import mongoose from 'mongoose';
import { Friendship } from '../../models/Friendship';
import { DEMO_USERS } from './ids';

type Status = 'pending' | 'accepted' | 'blocked';

interface FriendshipSpec {
  userId: mongoose.Types.ObjectId;
  friendId: mongoose.Types.ObjectId;
  status: Status;
}

// The unique index is the DIRECTED pair { userId, friendId }, so each directed
// edge is a distinct document. We upsert by that natural key (idempotent) and
// cover every state the friends UI needs:
//   - accepted friends (demo → alice, demo → bob)
//   - outgoing pending request (demo → carol)
//   - incoming pending request (dave → demo)
//   - blocked user (demo → dave)
const SPECS: FriendshipSpec[] = [
  { userId: DEMO_USERS.demo, friendId: DEMO_USERS.alice, status: 'accepted' },
  { userId: DEMO_USERS.demo, friendId: DEMO_USERS.bob, status: 'accepted' },
  { userId: DEMO_USERS.demo, friendId: DEMO_USERS.carol, status: 'pending' },
  { userId: DEMO_USERS.dave, friendId: DEMO_USERS.demo, status: 'pending' },
  { userId: DEMO_USERS.demo, friendId: DEMO_USERS.dave, status: 'blocked' },
];

export async function seedDemoSocial(): Promise<void> {
  const now = new Date();

  const ops = SPECS.map((spec) => ({
    updateOne: {
      filter: { userId: spec.userId, friendId: spec.friendId },
      update: {
        $set: {
          status: spec.status,
          acceptedAt: spec.status === 'accepted' ? now : undefined,
        },
        $setOnInsert: { createdAt: now },
      },
      upsert: true,
    },
  }));

  await Friendship.bulkWrite(ops);
  console.log(`[seed] friendships upserted: ${SPECS.length}`);
}