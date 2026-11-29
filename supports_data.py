"""Banques originales de lecture. | sépare les syllabes orales ; [] = lettres muettes.
Les variantes sont construites par groupes de quatre items, sans tirage aléatoire.
"""

LOTS = {}

def add(n, graph, short, middle, long, review, pseudo, syllables, note=''):
    LOTS[n] = dict(graph=graph, short=short.split(), middle=middle.split(),
                   long=long.split(), review=review.split(), pseudo=pseudo.split(),
                   syllables=syllables.split(), note=note)

add(1, 'a  i  y  o  u  e  é  è',
    '', '', '', '', '', 'a i y o u e é è',
    'Étape préparatoire : voyelles isolées puis suites séparées par des points. '
    'Chaque voyelle garde son son ; aucune fusion en ai, oi ou au. '
    'Les suites remplacent provisoirement les mots. Pas de faux mots de voyelles, '
    'pas de consonnes, pas de révision antérieure au premier lot.')

add(2, 'l  f  ch  s  m',
    'la mi fa sa le me se fil mal sol ma si',
    'lam[e] sal[e] fich[e] film fum[e] sèch[e] chèch[e] mi|m[e] li|m[e] sé|ché fi|lé fu|mé',
    'sa|lé fi|ché li|mé mi|mé sa|lé fi|ché li|mé mi|mé sa|lé fi|ché li|mé mi|mé',
    'a|mi é|mu é|lu mé|mo Li|li Sa|mi',
    'la|fi mo|chu sa|mé fi|lo ma|chi lu|fa cha|mi so|lu la|fi|mo chu|ma|lé fi|cha|lu mé|cho|la',
    'la li lo lu lé lè fa fi fo fu fé fè cha chi cho chu ché chè sa si so su sé sè ma mi mo mu mé mè',
    'Le lot 2 ne dispose pas de consonnes antérieures : les révisions portent sur les voyelles. '
    'Le vocabulaire régulier de trois syllabes est insuffisant ; les quatre extraterrestres '
    'du palier 3 portent donc cette difficulté. Les mots réels restent courts. '
    'Le s entre voyelles et ss sont réservés au lot 16.')

add(3, 'r  n  v  j  z',
    'ru[e] ni vu nu je zé|ro ju|ry ra|vi vé|lo re|vu ja|va No|ra',
    'riv[e] zon[e] nar|val lir[e] rir[e] rim[e] re|vu[e] vach[e] vo|lé ram[e] rar[e] a|rèn[e]',
    'a|ni|mal a|va|lé a|ni|mé ré|u|ni ré|vé|lé ma|ri|né fa|ri|né ra|vi|vé a|va|ri[e] é|va|lu[e] a|me|né re|ve|nu',
    'a|mi fil sol é|mu fum[e] lam[e]',
    'ra|nu vé|ji zo|ma ni|ru ja|vé vu|zo ré|na zi|fu na|jo|vé ru|zi|ma vi|né|jo za|ru|fi',
    'ra ri ro ru ré rè na ni no nu né nè va vi vo vu vé vè ja ji jo ju jé jè za zi zo zu zé zè',
    'c, g, p, t, b et d ne sont pas encore disponibles ; éviter leurs emplois, même dans les mots familiers.')

add(6, 'on  om  oi  an  am',
    'bon mon ton nom foi moi toi roi an ban pan ran[g]',
    'pon[t] ron[d] lon[g] tomb[e] pomp[e] jamb[e] voil[e] toil[e] lamp[e] cam[p] ban[c] cont[e]',
    'pan|ta|lon man|da|la can|di|da[t] a|ban|don a|ni|mal ré|vé|lé ma|ri|né ra|vi|vé la|va|bo pa|ra|di[s] py|ja|ma do|mi|no',
    'vé|lo ca|fé [h]i|bou ba|teau ta|pi[s] mouch[e]',
    'von|di jam|po boi|mu ran|té fom|ba tam|pu poi|na dan|ru mon|va|li choi|pa|nu lam|bi|ro van|to|mé',
    'bon pon ton don ron mon fon von jon zon bom pom tom dom rom mom fom vom jom zom boi poi toi doi roi moi foi voi joi choi ban pan tan dan ran man fan van jam tam pam bam',
    'on/om et an/am sont nasaux ; om/am devant b ou p. Ne pas nasaliser la voyelle devant une voyelle suivante. '
    'Les groupes consonantiques nouveaux sont réservés aux lots 9 et 10.')

add(7, 'en  em  ai  ei  ê  et',
    'lai[t] mai fai[t] ai|mé lai|né bai[e] rein[e] pein[e] rêv[e] fêt[e] fo|rê[t] pou|le[t]',
    'ven[t] den[t] len[t] tem[ps] em|port[e] pent[e] lain[e] mai|ri[e] vein[e] pei|né têt[e] vo|le[t]',
    'em|por|té en|vo|lé en|dor|mi en|rou|lé en|ru|mé ca|bi|ne[t] ro|bi|ne[t] mou|li|ne[t] pan|ta|lon can|di|da[t] la|va|bo py|ja|ma',
    'bon toi ban [h]i|bou lamp[e] voil[e]',
    'ven|di vem|po lai|vu pei|mo rê|nu vu|let lem|ba dem|pi rei|tu|ma fê|li|ro ben|ta|mu chai|vo|né',
    'ben pen ten den ren men fen ven jen zen tem pem bem dem rem lem mai lai tai dai rai nai fai vai bai chai pei lei rei vei nei mê rê tê fê bê nê met let ret jet fet det',
    'Dans les mots et fragments de cette série, et final se lit /è/. '
    'Les lettres de ai, ei, en et em restent groupées ; le t de et ne se grise pas séparément.')

add(8, 'er  ez  es',
    'les des mes tes ses nez ti|rer a|vez la|ver jou|er ai|mer vo|ler',
    'par|ler chan|ter mon|ter por|ter dan|ser tou|cher tom|ber gar|der dou|chez do|rez la|vez ti|rez',
    'a|va|ler a|ni|mer a|do|rer é|ta|ler ré|pa|rer re|gar|der ra|con|ter dé|cou|per re|co|pier dé|vo|rer dé|ta|cher dé|mo|lir',
    'bon peau roi lai[t] lamp[e] fêt[e]',
    'va|mer lo|nez pi|fer chu|rez té|mer da|nez zi|fer vu|pez la|vo|mer chu|na|rez mé|ta|ler ro|pi|nez',
    'mer ter ler fer ver ner jer cher per ber der mez tez lez fez vez nez jez chez pez bez dez les des mes tes ses',
    'Ici er et ez finaux valent /é/ ; es vaut /é/ dans les, des, mes, tes, ses. '
    'Dans les fragments inventés, annoncer cette convention. Le er de mer, fer et ver comme mots réels sera travaillé au lot 14.')

add(9, 'fr  pr  br  gr  tr  cr  dr  vr',
    'fri[t] pré bra[s] gri[s] tri cru dra[p] vrai frai[s] pri[s] bro[c] gro[s]',
    'frèr[e] prun[e] brèv[e] grav[e] truc crèm[e] drap[e] vrac froi[d] propr[e] brèch[e] grim[e]',
    'pré|pa|ré bri|co|lé gra|nu|lé cra|va|té a|bri|co[t] a|gri|col[e] ou|vri|rai dé|cri|rai pré|fé|ré re|trou|vé pré|ve|nu pan|ta|lon',
    'bon roi fêt[e] nez ca|fé [h]i|bou',
    'fra|mu pri|na bro|té gru|vi tra|jo cri|nu dra|mé vri|lo fro|na|mi pru|vi|té bra|mo|lu cré|na|vo',
    'fra fri fro fru fré frè pra pri pro pru pré prè bra bri bro bru bré brè gra gri gro gru gré grè tra tri tro tru tré trè cra cri cro cru cré crè dra dri dro dru dré drè vra vri vro vru vré vrè',
    'Le palier 1 conserve les attaques complexes du lot : les simplifier en CV ferait disparaître la cible. '
    'Ne pas ajouter les attaques en l du lot 10.')

add(10, 'fl  pl  bl  cl  gl',
    'flou flan pla[t] plu bloc blé clé clou gla[s] glu plo[t] pli',
    'flamm[e] flèch[e] plum[e] plat[e] cloch[e] clou[e] pli[e] pla|né tabl[e] sabl[e] glan[d] gla|né',
    'a|pla|ni dé|pli|é re|plan|té dé|plu|mé ou|bli|é ré|cla|mé dé|cla|ré é|cla|té dé|flo|ré dé|cla|mé pan|ta|lon pré|pa|ré',
    'pré tri cru roi nez bouch[e]',
    'fla|mu pli|na blo|té clu|vi gla|jo flo|nu pla|mé gli|ro flu|na|mi plo|vi|té bla|mo|lu clé|na|vo',
    'fla fli flo flu flé flè pla pli plo plu plé plè bla bli blo blu blé blè cla cli clo clu clé clè gla gli glo glu glé glè',
    'Les groupes fl, pl, bl, cl, gl restent entiers dès le palier 1. '
    'Les révisions reprennent aussi les attaques en r du lot 9.')

add(11, 'in  im  ain  ein  oin  ien',
    'pin fin vin bain main pain sein plein coin foin bien rien',
    'sa|pin ma|tin im|pair tim|br[e] pou|lain de|main pei[nt] frein poin[t] soin[s] chien lien',
    'im|po|li im|por|té im|plan|té in|vi|té é|cri|vain in|di|go im|pri|mé im|par|fai[t] main|te|nan[t] dé|cla|ré ou|bli|é a|pla|ni',
    'flou blé pré tri fêt[e] voil[e]',
    'vin|do tim|pa bain|ru fein|lo poin|vu vien|ma lin|fu pim|ba rain|to|mu pein|va|li loin|pi|ro chien|bu|né',
    'bin pin tin din rin min fin vin chin lin pim tim bim dim rim lim bain pain tain dain rain main fain vain chain lain bein pein tein dein rein mein fein vein poin boin toin doin roin moin foin loin bien pien tien dien rien mien fien vien chien lien',
    'in/im, ain/ein se révisent avec an/en et on ; oin reste distinct de oi et ien de in. '
    'im se place devant b ou p dans les mots réels.')

add(12, 'eu  œu  k  qu  gn  ph',
    'feu jeu bleu vœu nœu[d] ka|ki ki|lo coq qui quai gnou phar[e]',
    'peur beurr[e] cœur sœur ké|pi kart quatr[e] piqu[e] lign[e] vign[e] pho|to phoqu[e]',
    'dé|jeu|ner a|veu|glé eu|pho|ri[e] ki|mo|no ma|nœu|vré dé|mas|qué cam|pa|gnol com|pa|gnon or|phe|lin é|lé|phan[t] té|lé|phon[e] pho|to|graph[e]',
    'pin bain coin bien flou pré',
    'feu|mi vœu|na ka|lo qui|mé gna|vu phi|ro peu|ta kè|nu gnou|pa|li pha|vé|mo quou|ri|na cœur|ba|té',
    'feu veu peu teu deu neu meu leu cheu jeu bœu cœu fœu mœu nœu pœu ka ki ko ku ké kè qua qui quo qué què gna gni gno gnu gné gnè gnou gnon gnan pha phi pho phu phé phè phou phon phan',
    'eu et œu ont deux lectures régulières (/eu/ de feu et /eu/ de peur) : les mots fixent la lecture. '
    'Pour les fragments inventés ouverts, retenir la lecture de feu. ph vaut /f/ ; gn vaut le son de montagne.')

add(13, 'ge  gi  gy  ce  ci  ç',
    'gé|an[t] gen[s] gi|le[t] gi|tan gym ce ci cé|dé ça dé|çu re|çu fa|çon',
    'ge|nou gi|raf[e] gym|nast[e] ge|lé ce|la cinq ci|né le|çon gar|çon gla|çon fa|çad[e] ci|tron',
    'gi|ra|fon gi|ro|phar[e] ré|gi|men[t] gy|ro|scop[e] ci|né|ma ré|ci|té dé|ci|dé dé|ce|lé fa|çon|né re|ce|veur a|gen|cé é|pi|cé',
    'feu qui pin bien flou clé',
    'ge|mu gi|na gy|lo ce|ru ci|mé ça|vu çou|na çoi|mi gi|na|vo ce|ru|mé çam|pi|lo gy|ba|nu',
    'ge gi gy gé gè gea geo geou geon gean gin gien ce ci cé cè cy ça ço çu çou çoi çon çan çin cin cien cen',
    'g devant e/i/y vaut /j/ ; c devant e/i et ç valent /s/. '
    'Pas de cédille devant e ou i. gea et geo conservent /j/ devant a et o.')

add(14, 'es  er  el  ec',
    'fer mer ver sel tel quel bec sec gel test vest[e] rest[e]',
    'gest[e] pert[e] ver[t] [h]erb[e] miel ciel é|chec a|vec lec|tur[e] per|du ver|sé mer|ci',
    'es|ca|lier es|ca|beau es|ca|lad[e] es|to|ma[c] ca|ra|mel na|tu|rel é|ter|nel ma|ter|nel é|lec|triqu[e] di|rec|teur per|ro|que[t] é|ner|vé',
    'nez les feu bain clé pri[s]',
    'es|pa er|mu el|na ec|to per|mi sel|vu tes|ko mec|na es|ta|mu per|lo|ni bel|ca|ru rec|ta|vo',
    'es er el ec ser mel per nel pec mer sel mec ter der fel bel tel sec lec rec ver fer ner cer ger est esp esc rest vest',
    'e devant s, r, l, c consonantiques vaut /è/. Contraste avec er final /é/ et es /é/ du lot 8. '
    'Les fragments es, er, el, ec de cette série sont annoncés comme /è/ + consonne.')

add(15, 'elle  ette  esse  erre  enne',
    'bell[e] tell[e] pell[e] nett[e] cett[e] mess[e] fess[e] terr[e] serr[e] renn[e] benn[e] tienn[e]',
    'fi|cell[e] é|chell[e] lu|nett[e] ra|quett[e] vi|tess[e] a|dress[e] pierr[e] verr[e] an|tenn[e] in|dienn[e] an|cienn[e] É|tienn[e]',
    'mi|ra|bell[e] ba|ga|tell[e] a|llu|mett[e] o|me|lett[e] po|li|tess[e] ma|la|dress[e] ci|ta|dell[e] co|mé|dienn[e] ly|cé|enn[e] i|ta|lienn[e] é|ter|nell[e] ma|ter|nell[e]',
    'sel bec ver feu pin clé',
    'nell[e] vett[e] zess[e] merr[e] denn[e] zell[e] pett[e] jess[e] ta|mi|rell[e] vo|na|zett[e] pi|ru|ness[e] cha|lo|menn[e]',
    'bell[e] tell[e] pell[e] mell[e] nell[e] fell[e] nett[e] tett[e] lett[e] mett[e] vett[e] rett[e] fess[e] tess[e] ness[e] mess[e] ress[e] dess[e] terr[e] serr[e] merr[e] ferr[e] perr[e] berr[e] renn[e] benn[e] tenn[e] menn[e] denn[e] fenn[e]',
    'e devant consonne double vaut /è/ ; le e final reste muet. '
    'Les finales enne n’ont pas le son nasal de en. Les formes esse anticipant ss sont limitées à la finale explicitement enseignée ici.')

add(16, 'ss  ase  ise  ose',
    'bass[e] cass[e] mass[e] tass[e] liss[e] ros[e] chos[e] vas[e] bas[e] cas[e] mis[e] vis[e]',
    'poi|sson poi|son cou|ssin cou|sin de|sser[t] dé|ser[t] russ[e] rus[e] viss[e] o|sé pa|ssé po|sé',
    'ra|ma|ssé ta|pi|ssé dé|pa|ssé dé|vi|ssé a|rro|sé dé|po|sé a|mu|sé re|fu|sé em|bra|sser em|bra|ser a|pai|san[t] voi|si|nag[e]',
    'ver sel feu bain clé pri[s]',
    'a|sso i|sa o|so u|sa ma|ssi lo|sé ri|ssu va|si ta|ma|sso pi|ro|sé nu|vi|ssa ca|lo|si',
    'a|ssa a|ssi a|sso a|ssu e|ssa e|ssi i|ssa i|sso o|ssa o|ssi u|ssa u|ssi a|sa a|si a|so i|sa i|si i|so o|sa o|si o|so u|sa u|si u|so',
    'ss entre voyelles vaut /s/ ; s seul entre voyelles vaut /z/. '
    'Les grilles de syllabes emploient de courts fragments de deux syllabes pour conserver ce contexte. '
    'Éviter de présenter si isolé comme un /zi/.')

add(17, 'ill  ail  eil  euil  ouil',
    'fill[e] bill[e] grill[e] quill[e] ail rail bail dé|tail so|leil ré|veil seuil deuil',
    'si|llon brill[e] ca|illou tra|vail por|tail con|seil pa|reil fau|teuil che|vreuil fe|nouil cer|feuil treuil',
    'pa|pi|llon co|qui|llag[e] gas|pi|llé pa|vi|llon a|tti|rail gou|ver|nail é|ven|tail a|ppa|reil é|cu|reuil té|lé|phon[e] é|lé|phan[t] cam|pa|gnol',
    'ros[e] tass[e] terr[e] sel qui pin',
    'nill[e] sill[e] vail neil beuil douil zill[e] jail ra|mi|llé ta|vo|nail pi|ru|neil ca|lo|feuil',
    'ill[e] bill[e] fill[e] pill[e] quill[e] grill[e] ail bail dail fail jail mail nail pail rail tail vail zeil beil deil feil meil neil peil reil teil veil beuil deuil feuil geuil leuil meuil neuil peuil reuil teuil veuil bouil chouil douil fouil gouil jouil louil mouil nouil pouil rouil touil',
    'Les séries ill, ail, eil, euil, ouil ciblent la lecture de fille et le son final de travail, soleil, fauteuil, fenouil. '
    'Les exceptions ville, mille, tranquille ne figurent pas dans les grilles. '
    'Les finales aille, eille, euille, ouille sont réservées au lot 18.')

add(18, 'aille  eille  euille  ouille',
    'paill[e] taill[e] maill[e] faill[e] veill[e] treill[e] feuill[e] fouill[e] rouill[e] mouill[e] bouill[e] nouill[e]',
    'ba|taill[e] é|caill[e] mu|raill[e] mé|daill[e] o|reill[e] a|beill[e] cor|beill[e] gro|seill[e] bou|teill[e] gre|nouill[e] ci|trouill[e] dé|pouill[e]',
    're|trou|vaill[es] re|pré|saill[es] ra|ta|touill[e] dé|bar|bouill[e] dé|ver|rouill[e] por|te|feuill[e] co|qui|llag[e] pa|pi|llon é|cu|reuil a|ppa|reil é|ven|tail té|lé|phon[e]',
    'deuil ail so|leil bill[e] ros[e] terr[e]',
    'naill[e] peill[e] beuill[e] douill[e] zaill[e] zeill[e] neuill[e] vouill[e] ta|mi|raill[e] po|lu|neill[e] va|ro|feuill[e] chi|na|bouill[e]',
    'baill[e] caill[e] daill[e] faill[e] gaill[e] jaill[e] laill[e] maill[e] naill[e] paill[e] raill[e] taill[e] vaill[e] veill[e] beill[e] deill[e] feill[e] meill[e] neill[e] peill[e] reill[e] teill[e] beuill[e] deuill[e] feuill[e] leuill[e] meuill[e] peuill[e] reuill[e] teuill[e] bouill[e] chouill[e] douill[e] fouill[e] gouill[e] jouill[e] louill[e] mouill[e] nouill[e] pouill[e] rouill[e] touill[e]',
    'Contraster ail/aille, eil/eille, euil/euille, ouil/ouille sans ajouter une syllabe au e muet. '
    'Les couleurs et les arcs suivent les syllabes orales ; certaines suites longues restent monosyllabiques.')

add(19, 'ay  oy  tion  w  x',
    'ra|yon cra|yon pa|yeur no|yau vo|yon[s] mo|yen web ki|wi watt wa|gon ax[e] ta|xi',
    'pa|yé vo|yag[e] ro|yal no|yé na|tion po|tion ac|tion sta|tion six si|xièm[e] text[e] ex|il',
    'ba|la|yé a|bo|yé vo|ya|gé ne|tto|yé é|mo|tion lo|ca|tion é|di|tion a|tten|tion wa|lla|by xy|lo|phon[e] sa|xo|phon[e] a|mou|reu[x]',
    'deuil feuill[e] quill[e] pri[s] ros[e] clé',
    'va|yon fo|yé la|tion wa|mi a|xa vo|yo ti|tion wi|nu ra|vo|yon ma|ni|tion wa|lo|pi a|xo|mé',
    'a|yé o|yé a|yon o|yon a|ya a|yo a|yu o|ya o|yo o|yu tion a|tion i|tion o|tion wa wi wo wé wou xa xi xo xu ax ix ox ex',
    'ay et oy se lisent en contexte ; tion vaut /sion/. w peut valoir /v/ (wagon) ou /ou/ (kiwi) ; '
    'x vaut /ks/ (taxi), /gz/ (xylophone), /z/ (sixième), /s/ (six), ou reste muet (amoureux). '
    'Pour les pseudo-mots : w = /ou/, x = /ks/. Les fragments ay/oy seuls ne sont pas retenus au palier 1.')

add(20, 'un  um  yn  ym',
    'un brun au|cun cha|cun co|mmun par|fum lynx t[h]ym lun|di [h]umbl[e] sym|bol[e] tym|pan',
    'jun|gl[e] un[s] em|prun[t] dé|fun[t] [h]umbl[e] syn|t[h]ès[e] la|rynx pha|rynx cym|bal[e] syn|tax[e] par|fum syn|cop[e]',
    'im|por|tun em|prun|té sym|pho|niqu[e] lum|ba|go syn|t[h]é|tiqu[e] la|ryn|gé pha|ryn|gé o|lym|piqu[e] sym|pa|t[h]iqu[e] sym|bo|liqu[e] sym|pho|ni[e] syn|t[h]é|tis[e]',
    'ra|yon ta|xi paill[e] feuill[e] pin bain',
    'vun|do lum|pa syn|vo tym|ba zun|di fum|po lyn|té sym|bu brun|ta|mi phum|pa|lo syn|vo|ré tym|ba|nu',
    'bun pun tun dun run mun fun vun chun lun brun prun crun frun grun trun plum bum pum tum dum rum lum fum chum sym tym cym pym rym lym myn syn lyn dyn pyn fyn vyn chyn',
    'un/um et yn/ym se lisent avec une voyelle nasale ; accepter les variantes régionales de brun et brin. '
    'um devant b ou p ; ym notamment devant b ou p. '
    'Vocabulaire rare : faire connaître oralement lynx, thym, tympan, larynx, pharynx, cymbale. '
    'Album, minimum et maximum ne conviennent pas à cette série nasale.')
