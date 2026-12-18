import type { LocoId, StoryId } from './types';

export type Resource = 'cash' | 'fuel' | 'water' | 'supplies' | 'spares' | 'sand' | 'condition' | 'morale';
export type Effects = Partial<Record<Resource | 'days', number>>;

export interface Outcome {
  /** Relative weight among this choice's outcomes. */
  weight: number;
  text: string;
  effects: Effects;
}

export interface Requirement {
  resource: Resource;
  min: number;
}

export interface Choice {
  id: string;
  label: string;
  hint?: string;
  requires?: Requirement[];
  /** Optional per-locomotive multiplier on the FIRST outcome's weight. */
  firstOutcomeByLoco?: Partial<Record<LocoId, number>>;
  outcomes: Outcome[];
}

export interface GameEvent {
  id: string;
  title: string;
  /** Emmy's lookout call. */
  text: string;
  art: 'cattle' | 'washout' | 'drifter' | 'hotbox' | 'smoke' | 'tower' | 'bandits' | 'travelers' | 'coal' | 'storm' | 'sickness' | 'tools' | 'trestle' | 'flood' | 'dust' | 'rival' | 'ambush';
  /** Random-pool weight (0 = scripted only). */
  weight: number;
  stories?: StoryId[];
  requiresLoco?: LocoId[];
  choices: Choice[];
}

const E = (o: GameEvent) => o;

export const EVENTS: Record<string, GameEvent> = {
  cattle: E({
    id: 'cattle', title: 'Cattle on the Line', art: 'cattle', weight: 0.6,
    text: 'Emmy leans out of the cab: "Cattle! A whole herd across the rails, maybe half a mile ahead!"',
    choices: [
      { id: 'horn', label: 'Lean on the horn and ease off', hint: 'Usually works. Costs a little time.',
        outcomes: [
          { weight: 75, text: 'The herd scatters at the horn. You lose a few hours but nobody gets hurt.', effects: { days: 0.25 } },
          { weight: 25, text: 'The cattle just stare. You end up stopping anyway and nudging through at a crawl.', effects: { days: 0.6, morale: -3 } },
        ] },
      { id: 'wait', label: 'Stop and wait them out', hint: 'Safe, slow, and the crew gets a breather.',
        outcomes: [ { weight: 1, text: 'You stop, brew coffee, and watch the herd wander off. The crew enjoys the break.', effects: { days: 1, morale: 6, supplies: -3 } } ] },
      { id: 'push', label: 'Push straight through', hint: 'Fast, if you are lucky.',
        outcomes: [
          { weight: 55, text: 'The herd parts just in time. Emmy lets out a breath she did not know she was holding.', effects: { morale: -2 } },
          { weight: 45, text: 'You clip a steer. The pilot is bent and an angry rancher sends a bill to the next depot.', effects: { condition: -16, cash: -90, morale: -6 } },
        ] },
    ],
  }),
  washout: E({
    id: 'washout', title: 'Washout Ahead', art: 'washout', weight: 1,
    text: '"Track looks wrong up there," Emmy calls. "Rain has eaten the ballast out from under it."',
    choices: [
      { id: 'detour', label: 'Back up and take the old spur', outcomes: [ { weight: 1, text: 'The spur is overgrown but sound. It costs a day and extra fuel.', effects: { days: 1, fuel: -14 } } ] },
      { id: 'shore', label: 'Shore it up with spare parts', requires: [{ resource: 'spares', min: 1 }],
        outcomes: [ { weight: 1, text: 'Ties and spikes from the parts box hold the gap. You roll on carefully.', effects: { spares: -1, days: 0.4 } } ] },
      { id: 'risk', label: 'Creep across and hope', outcomes: [
        { weight: 50, text: 'The rails sag and groan, but hold.', effects: { days: 0.1 } },
        { weight: 50, text: 'The track drops under the drivers. You get across with a twisted frame.', effects: { condition: -30, morale: -8 } },
      ] },
    ],
  }),
  drifter: E({
    id: 'drifter', title: 'A Drifter Flags You Down', art: 'drifter', weight: 0.8,
    text: 'A dusty stranger stands by the track waving a hat. "Ride to the next depot? I can work."',
    choices: [
      { id: 'take', label: 'Give them a ride', outcomes: [
        { weight: 60, text: 'The drifter shovels, cooks, and fixes a leaky valve. You arrive with a spare part you did not have.', effects: { supplies: -3, spares: 1, morale: 4 } },
        { weight: 40, text: 'The drifter is gone by morning, and so is part of the cash box.', effects: { supplies: -3, cash: -120, morale: -6 } },
      ] },
      { id: 'decline', label: 'Wave and keep rolling', outcomes: [ { weight: 1, text: 'You leave the stranger to the next train.', effects: {} } ] },
    ],
  }),
  hotbox: E({
    id: 'hotbox', title: 'Hot Box', art: 'hotbox', weight: 1,
    text: '"Smoke from the trailing axle!" Emmy shouts. "Smells like a bearing cooking."',
    choices: [
      { id: 'repack', label: 'Stop and repack the bearing', requires: [{ resource: 'spares', min: 1 }],
        outcomes: [ { weight: 1, text: 'A messy hour with waste and oil, and the axle runs cool again.', effects: { spares: -1, days: 0.3, condition: 4 } } ] },
      { id: 'cool', label: 'Stop and let it cool', outcomes: [ { weight: 1, text: 'You wait a day for the box to cool and limp on.', effects: { days: 1, condition: -8 } } ] },
      { id: 'ignore', label: 'Run on it', outcomes: [
        { weight: 35, text: 'It somehow holds.', effects: {} },
        { weight: 65, text: 'The bearing seizes and grinds. Real damage.', effects: { condition: -26 } },
      ] },
    ],
  }),
  smoke: E({
    id: 'smoke', title: 'Prairie Fire', art: 'smoke', weight: 0.8,
    text: '"Smoke on the horizon, and it is moving our way," Emmy says.',
    choices: [
      { id: 'wait', label: 'Wait it out on a creek bridge', outcomes: [ { weight: 1, text: 'The fire passes south. You lose a day.', effects: { days: 1, supplies: -6 } } ] },
      { id: 'run', label: 'Outrun it', firstOutcomeByLoco: { bullet: 1.8, road: 1.2, kettle: 0.7 }, outcomes: [
        { weight: 55, text: 'You beat the fire line with sparks raining on the roof.', effects: { fuel: -6, morale: -3 } },
        { weight: 45, text: 'The fire catches you. Scorched paint, cracked glass, a frightened crew.', effects: { fuel: -6, condition: -18, morale: -10 } },
      ] },
    ],
  }),
  tower: E({
    id: 'tower', title: 'Dry Water Tower', art: 'tower', weight: 1.2, requiresLoco: ['kettle'],
    text: '"The tower is bone dry," Emmy calls down. "Someone left the valve open."',
    choices: [
      { id: 'pump', label: 'Hand-pump from the creek', outcomes: [ { weight: 1, text: 'Back-breaking work, but the tank fills.', effects: { days: 0.6, water: 30, morale: -4 } } ] },
      { id: 'press', label: 'Press on with what you have', outcomes: [ { weight: 1, text: 'You roll on, watching the gauge glass.', effects: {} } ] },
    ],
  }),
  bandits: E({
    id: 'bandits', title: 'Riders on the Ridge', art: 'bandits', weight: 0.7,
    text: '"Riders on the ridge, closing fast," Emmy says quietly. "They are not here to wave."',
    choices: [
      { id: 'pay', label: 'Stop and pay them off', requires: [{ resource: 'cash', min: 150 }],
        outcomes: [ { weight: 1, text: 'They take the money and ride off laughing.', effects: { cash: -150, morale: -4 } } ] },
      { id: 'run', label: 'Open the throttle and run', firstOutcomeByLoco: { bullet: 3, road: 1.5, kettle: 0.6 }, outcomes: [
        { weight: 50, text: 'You leave them choking on cinders.', effects: { fuel: -5, morale: 5 } },
        { weight: 50, text: 'They catch the rear car and take what they can carry.', effects: { fuel: -5, cash: -220, condition: -8, morale: -10 } },
      ] },
    ],
  }),
  travelers: E({
    id: 'travelers', title: 'Stranded Travelers', art: 'travelers', weight: 0.8,
    text: '"There is a wagon broken down by the track," Emmy says. "A family. They look hungry."',
    choices: [
      { id: 'help', label: 'Share supplies and give them a lift', requires: [{ resource: 'supplies', min: 6 }], outcomes: [
        { weight: 60, text: 'They thank you all the way to the next stop and press a few coins on you.', effects: { supplies: -6, morale: 12, cash: 40 } },
        { weight: 40, text: 'They have nothing to give but thanks. The crew feels good about it anyway.', effects: { supplies: -6, morale: 10 } },
      ] },
      { id: 'pass', label: 'Point them to the next town', outcomes: [ { weight: 1, text: 'You roll past. Nobody says much for a while.', effects: { morale: -6 } } ] },
    ],
  }),
  coal: E({
    id: 'coal', title: 'Abandoned Fuel Car', art: 'coal', weight: 0.7,
    text: '"A derailed fuel car on the siding," Emmy calls. "Looks like nobody is coming back for it."',
    choices: [
      { id: 'take', label: 'Stop and salvage it', outcomes: [
        { weight: 80, text: 'Good fuel, free for the hauling.', effects: { days: 0.4, fuel: 14 } },
        { weight: 20, text: 'Mostly mud and slag, but you scrape together a little.', effects: { days: 0.4, fuel: 6 } },
      ] },
      { id: 'leave', label: 'Not worth the time', outcomes: [ { weight: 1, text: 'You keep to the timetable.', effects: {} } ] },
    ],
  }),
  storm: E({
    id: 'storm', title: 'Thunderstorm', art: 'storm', weight: 1,
    text: '"That sky is going green," Emmy says. "Big storm coming."',
    choices: [
      { id: 'shelter', label: 'Shelter in a cut until it passes', outcomes: [ { weight: 1, text: 'Hail hammers the roof all night. You move on at dawn.', effects: { days: 1, supplies: -6 } } ] },
      { id: 'push', label: 'Push through the rain', outcomes: [
        { weight: 60, text: 'Wet, loud, and miserable, but you keep moving.', effects: { morale: -5, condition: -4 } },
        { weight: 40, text: 'Lightning blows out the headlamp and a gust strips the cab roof.', effects: { morale: -8, condition: -18 } },
      ] },
    ],
  }),
  sickness: E({
    id: 'sickness', title: 'Fever in the Crew', art: 'sickness', weight: 0.7,
    text: '"The fireman is burning up," Emmy says. "He needs rest."',
    choices: [
      { id: 'rest', label: 'Stop a day and let him rest', outcomes: [ { weight: 1, text: 'A day of broth and sleep, and he is back on his feet.', effects: { days: 1, supplies: -6, morale: 4 } } ] },
      { id: 'push', label: 'Keep going, short-handed', outcomes: [ { weight: 1, text: 'Everyone works harder. Tempers fray.', effects: { morale: -14, condition: -4 } } ] },
    ],
  }),
  tools: E({
    id: 'tools', title: 'Shaken Loose', art: 'tools', weight: 0.6,
    text: '"Something just bounced off the tender," Emmy says. "I think that was the parts box lid."',
    choices: [
      { id: 'search', label: 'Walk back and search', outcomes: [
        { weight: 70, text: 'You find most of it scattered along the ballast.', effects: { days: 0.3 } },
        { weight: 30, text: 'You find nothing but sagebrush. A spare part is gone.', effects: { days: 0.3, spares: -1 } },
      ] },
      { id: 'leave', label: 'Let it go', outcomes: [ { weight: 1, text: 'A spare part is lost somewhere back down the line.', effects: { spares: -1 } } ] },
    ],
  }),

  // ---------------------------------------------------------- scripted leg beats (weight 0: never random)
  trestle: E({
    id: 'trestle', title: 'The Rotten Trestle', art: 'trestle', weight: 0,
    text: 'Emmy hangs off the cab step, staring down. "Half those timbers are black with rot. That gully is a long way down."',
    choices: [
      { id: 'reinforce', label: 'Brace the worst bents with spare parts', hint: 'Slow and sure.', requires: [{ resource: 'spares', min: 1 }],
        outcomes: [ { weight: 1, text: 'You spike in braces and cross at a walk. The trestle groans but holds.', effects: { spares: -1, days: 0.5, morale: 4 } } ] },
      { id: 'crawl', label: 'Crawl across at walking pace', hint: 'Light engines fare better.', firstOutcomeByLoco: { bullet: 1.4, road: 1.0, kettle: 1.2 },
        outcomes: [
          { weight: 65, text: 'Every creak makes the crew flinch, but you reach the far side.', effects: { days: 0.2, morale: -4 } },
          { weight: 35, text: 'A bent gives way under the trailing truck. You make it across with a cracked frame and spilled cargo.', effects: { days: 0.3, condition: -22, cash: -70, morale: -10 } },
        ] },
      { id: 'bypass', label: 'Back up and take the valley bypass', hint: 'Safe, but long.',
        outcomes: [ { weight: 1, text: 'The old valley line winds for miles, but nobody falls into a gully.', effects: { days: 1.5, fuel: -10 } } ] },
    ],
  }),
  flood: E({
    id: 'flood', title: 'River in Flood', art: 'flood', weight: 0,
    text: '"The Silver River is over the low bridge," Emmy calls. "Brown water, fast, and full of fence posts."',
    choices: [
      { id: 'wait', label: 'Wait for the water to drop', hint: 'Costs days and food.',
        outcomes: [
          { weight: 60, text: 'It drops overnight. You cross in the morning with the rails still dripping.', effects: { days: 1, supplies: -2 } },
          { weight: 40, text: 'It rains again upstream. Two long days pass before the bridge reappears.', effects: { days: 2, supplies: -2, morale: -6 } },
        ] },
      { id: 'ford', label: 'Ease across the flooded bridge', hint: 'Heavy engines hold the rail better.', firstOutcomeByLoco: { kettle: 1.6, road: 1.2, bullet: 0.6 },
        outcomes: [
          { weight: 55, text: 'Water boils around the wheels, but the weight of the engine keeps you on the rail.', effects: { days: 0.2, condition: -4 } },
          { weight: 45, text: 'Debris slams the pilot and water floods the running gear. You limp out the far side.', effects: { days: 0.3, condition: -20, morale: -8 } },
        ] },
      { id: 'barge', label: 'Pay the ferryman to barge the cargo across', requires: [{ resource: 'cash', min: 90 }],
        outcomes: [ { weight: 1, text: 'The barge takes the cargo; you run the light engine over the shallow ford. Pricey, but painless.', effects: { cash: -90, days: 0.5 } } ] },
    ],
  }),
  dust: E({
    id: 'dust', title: 'Black Blizzard', art: 'dust', weight: 0,
    text: '"Wall of dust on the horizon," Emmy says, tying a bandana over her face. "I can\'t see the end of the train."',
    choices: [
      { id: 'shelter', label: 'Stop and seal up the cab', outcomes: [ { weight: 1, text: 'You wait it out with wet rags over every gap. It passes by dusk.', effects: { days: 1, supplies: -3, morale: -3 } } ] },
      { id: 'blind', label: 'Run blind at reduced speed', outcomes: [
        { weight: 50, text: 'Grit in every bearing, but you keep moving.', effects: { condition: -8, morale: -4 } },
        { weight: 50, text: 'Sand chokes the air intakes and scours the running gear.', effects: { condition: -18, morale: -6, fuel: -4 } },
      ] },
      { id: 'sand', label: 'Spend sand on the rails and push through', hint: 'Sand keeps the wheels from skating on drifts.', requires: [{ resource: 'sand', min: 1 }],
        outcomes: [ { weight: 1, text: 'You sand the drifted rail and grind through the worst of it.', effects: { sand: -1, condition: -5, days: 0.3 } } ] },
    ],
  }),
  rival: E({
    id: 'rival', title: 'A Rival Crew', art: 'rival', weight: 0,
    text: '"Engine on the parallel line, flying the Kestrel Railroad flag," Emmy grins. "Their driver is waving a fistful of money. He wants a race."',
    choices: [
      { id: 'race', label: 'Race them to the water stop', hint: 'Fast engines win. Wagers are paid in cash.', firstOutcomeByLoco: { bullet: 3, road: 1.1, kettle: 0.45 },
        outcomes: [
          { weight: 50, text: 'You leave them in your smoke and collect the wager. The crew will tell this story for years.', effects: { cash: 120, morale: 14, fuel: -6, condition: -5 } },
          { weight: 50, text: 'They pull ahead and stay there. You pay up, and the crew sulks.', effects: { cash: -80, morale: -8, fuel: -6, condition: -5 } },
        ] },
      { id: 'trade', label: 'Wave them down and trade news and supplies', outcomes: [ { weight: 1, text: 'They swap a spare part for some of your food, and tell you which water towers are dry.', effects: { supplies: -6, spares: 1, morale: 4 } } ] },
      { id: 'ignore', label: 'Keep to your own business', outcomes: [ { weight: 1, text: 'They toot a mocking whistle as they pass.', effects: { morale: -3 } } ] },
    ],
  }),
  ambush: E({
    id: 'ambush', title: 'Ambush at Dry Gulch', art: 'ambush', weight: 0,
    text: '"Rails are blocked with rocks in the gulch," Emmy whispers. "Riders on both rims. This is a holdup."',
    choices: [
      { id: 'ram', label: 'Ram the barricade at full steam', hint: 'Heavy engines shrug it off; light ones don\'t.', firstOutcomeByLoco: { kettle: 1.5, road: 1.3, bullet: 0.5 },
        outcomes: [
          { weight: 55, text: 'Rock flies everywhere and you burst through before they can reach the cars.', effects: { condition: -12, morale: 8 } },
          { weight: 45, text: 'You derail a truck on the rubble. By the time you rerail, they have taken a cut of the cargo.', effects: { condition: -24, cash: -120, days: 0.6, morale: -10 } },
        ] },
      { id: 'pay', label: 'Pay the toll', requires: [{ resource: 'cash', min: 150 }],
        outcomes: [ { weight: 1, text: 'You pay. They clear the rocks themselves and ride off laughing.', effects: { cash: -150, morale: -8, days: 0.3 } } ] },
      { id: 'reverse', label: 'Back out and wait for the marshal at the last siding', outcomes: [ { weight: 1, text: 'The marshal and a posse clear the gulch. It costs you a day and a half.', effects: { days: 1.5, fuel: -5, supplies: -2 } } ] },
    ],
  }),
};

export const RANDOM_EVENT_IDS = Object.values(EVENTS).filter((e) => e.weight > 0).map((e) => e.id);
