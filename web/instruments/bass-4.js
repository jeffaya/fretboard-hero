(() => {'use strict';
const pc=n=>window.MusicTheory.PC[n];
const courses=[['E',28],['A',33],['D',38],['G',43]].map(([name,midi])=>({name,pc:pc(name),midi}));window.FRETBOARD_INSTRUMENTS=window.FRETBOARD_INSTRUMENTS||{};window.FRETBOARD_INSTRUMENTS.bass4={id:'bass-4',family:'bass',label:'Bass 4',courses,fretOptions:[12,15,17,21,24],maxFret:24,woundStrings:4,features:{
    pentatonic: {label:'Penta', control:'POSITIONS', options:['all','1','2','3','4','5'], initial:'all'},
    chords: {label:'Chords', control:'STRINGS', options:['all','EAD','ADG'], initial:'ADG'},
    arpeggios: {label:'Arpeggios', control:'TYPE', options:['triad','7th'], initial:'triad'}
  },
triadSets:{EAD:[0,1,2],ADG:[1,2,3]},defaultTriadSet:'ADG',pentatonic:{anchorCourse:0,stringPairs:{1:[[0,3],[0,2],[0,2],[0,2]],2:[[3,5],[2,5],[2,5],[2,4]],3:[[5,7],[5,7],[5,7],[4,7]],4:[[7,10],[7,10],[7,9],[7,9]],5:[[10,12],[10,12],[9,12],[9,12]]}}};})();
