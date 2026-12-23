# How the Burner drafts became rules of play

This game was built with two working drafts in mind: the *Burner AI Constitution* and *The Machine's Code*. Both are unadopted. Nobody behind them reviewed or endorsed this game, and nothing is quoted from them. What follows is this project's own reading, turned into things you can do and things the game will not do.

| Idea, in our words | What the game does | Where to look |
|---|---|---|
| A machine can always be stopped | T ends a shared ride at once, from either seat. Changing your mind cancels a switch. A switch at speed waits until the bike has stopped. | `sim/game.ts` `endRide`, `wantSwitch` |
| No is a full answer | A refused trade changes nothing. An offer you ignore lapses, and a late yes does nothing. | `offer-no`, `accept` |
| One yes covers one thing | Each trade and each ride is asked for again. Nobody can answer their own offer. | `offerTrade`, `offerRide` |
| Your lock holds | A locked bike cannot be ridden, whistled for, sent on errands or unlocked by itself. | `lock` |
| Say it once, then follow the human | Barbara and the bikes advise. The person decides. | `sim/story.ts` |
| A machine never passes for a person | The helper in an empty seat is called Assist, says it is not a person, and leaves when the player returns. | `assist` |
| Ask before you fix | Barbara is asked what she wants before anyone touches her. | chapter 3 |
| What you share is yours | V stops the journal writing about you. At the end you keep your page or burn it, and burning also clears the log behind it. | `offRec`, `moment` |
| Leave some places unmeasured | In the Quiet Ring the lamps go down and the objective hint disappears. | `QUIET` |

The game was written by an AI (Claude) from a human's brief. The credits say so too.
