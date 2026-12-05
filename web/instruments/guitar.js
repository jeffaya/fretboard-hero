(() => {'use strict';
const pc=n=>window.MusicTheory.PC[n];
const courses=[['E',40],['A',45],['D',50],['G',55],['B',59],['E',64]].map(([name,midi])=>({name,pc:pc(name),midi}));
const profile={id:'guitar-6',family:'guitar',label:'Guitar',courses,fretOptions:[12,15,17,21],maxFret:21,woundStrings:3,
features:{
    pentatonic: {label:'Penta', control:'POSITIONS', options:['all','1','2','3','4','5'], initial:'all'},
    triads: {label:'Triads', control:'STRINGS', options:['all','EAD','ADG','DGB','GBE'], initial:'GBE'},
    caged: {label:'CAGED', control:'SHAPE', options:['all','C','A','G','E','D'], initial:'all'}
  },
triadSets:{EAD:[0,1,2],ADG:[1,2,3],DGB:[2,3,4],GBE:[3,4,5]},defaultTriadSet:'GBE',pentatonic:{anchorCourse:0,stringPairs:{1:[[0,3],[0,2],[0,2],[0,2],[0,3],[0,3]],2:[[3,5],[2,5],[2,5],[2,4],[3,5],[3,5]],3:[[5,7],[5,7],[5,7],[4,7],[5,8],[5,7]],4:[[7,10],[7,10],[7,9],[7,9],[8,10],[7,10]],5:[[10,12],[10,12],[9,12],[9,12],[10,12],[10,12]]}},
caged:{systemLabel:'CAGED chord',templates:{C:[[1,3,'root'],[2,2,'third'],[3,0,'fifth'],[4,1,'root'],[5,0,'third']],A:[[1,0,'root'],[2,2,'fifth'],[3,2,'root'],[4,2,'third'],[5,0,'fifth']],G:[[0,3,'root'],[1,2,'third'],[2,0,'fifth'],[3,0,'root'],[4,0,'third'],[5,3,'root']],E:[[0,0,'root'],[1,2,'fifth'],[2,2,'root'],[3,1,'third'],[4,0,'fifth'],[5,0,'root']],D:[[2,0,'root'],[3,2,'fifth'],[4,3,'root'],[5,2,'third']]},anchors:{C:[1,3],A:[1,0],G:[0,3],E:[0,0],D:[2,0]},order:['C','A','G','E','D']}};window.FRETBOARD_INSTRUMENTS=window.FRETBOARD_INSTRUMENTS||{};window.FRETBOARD_INSTRUMENTS.guitar=profile;})();
