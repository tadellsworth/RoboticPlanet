# What each animal needs in the game. px: a frame of the strip; W: the frame's width in the model's units; tile: tiles a unit
# (so the body is the asked-for length); pick: the owner's option (A, B or C, all still in the models); size: FAUNA_KINDS size; anchor: where the animal stands in the frame.
KINDS = {
 'gnu':   dict(pick='A', file='gnu-side.webp', key='fauna-gnu-side-savanna', px=200, W=2.15, tile=.78/1.53, size=.75, anchor=(.4442,.7123), stride=(.95,2.35)),
 'bison': dict(pick='A', file='bison-side.webp', key='fauna-bison-side-springs', px=232, W=2.05, tile=1.05/1.52, size=1.1, anchor=(.4756,.6871), stride=(.80,1.95)),
 'doe':   dict(pick='A', file='deer-side.webp', key='fauna-deer-side', px=176, W=2.30, tile=.62/1.48, size=.64, anchor=(.4261,.8652), stride=(.98,2.5)),
 'stag':  dict(pick='A', file='stag-side.webp', key='fauna-stag-side', px=176, W=2.30, tile=.62/1.48, size=.64, anchor=(.4261,.8652), stride=(.98,2.5)),
 'boar':  dict(pick='A', file='boar-side.webp', key='fauna-boar-side-emerald', px=160, W=2.16, tile=.56/1.80, size=.56, anchor=(.4398,.6860), stride=(.78,1.90)),
 'rooster': dict(pick='A', file='junglefowl-side.webp', key='fauna-junglefowl-side-emerald', px=80, q=82, W=1.56, tile=.33/1.30, size=.27, anchor=(.5897,.8395), stride=(.46,1.10)),
 'hen':   dict(pick='A', file='junglehen-side.webp', key='fauna-junglehen-side-emerald', px=80, q=82, W=1.56, tile=.33/1.30, size=.27, anchor=(.5897,.8395), stride=(.46,1.10)),
 'gator': dict(pick='C', file='alligator-walk.webp', key='fauna-alligator-walk-swamp', px=224, W=2.12, tile=1.3/2.0, size=.71, anchor=(.618,.5), stride=(.40,.90)),
 'swimmer': dict(pick='C', file='alligator-swim.webp', q=80, key='fauna-alligator-swim-swamp', px=224, W=2.12, tile=1.3/2.0, size=.71, anchor=(.618,.5), stride=(.80,1.0)),
}
for k in KINDS.values(): k['scale'] = round(k['W']*k['tile']/k['size'], 3); k['strideT'] = [round(s*k['tile'],3) for s in k['stride']]
FRAMES = {k: [f'walk{i}' for i in range(12)] + ([f'run{i}' for i in range(12)] + ['stand','graze','chew','alert'] if k != 'gator' else ['left','still','right']) for k in KINDS}
FRAMES['rooster'] = FRAMES['hen'] = [f'walk{i}' for i in range(6)] + [f'run{i}' for i in range(6)] + ['stand','pick','peck','look']
FRAMES['swimmer'] = [f'swim{i}' for i in range(12)] + ['floatL','floatS','floatR']
if __name__ == '__main__':
    import json; print(json.dumps(KINDS, indent=1))
