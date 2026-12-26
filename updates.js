// The developer log shown by Settings > Updates, newest day first. ONE ENTRY PER DAY, written for players in plain, friendly words,
// one SHORT line per change (a few words to one short sentence: long lines cost translation effort and are tiring to read).
// When more changes land on a day that already has an entry, edit that entry to describe where things ended up (never list the steps
// taken on the way, or things that were replaced the same day). Every entry has its Spanish (es) and Simplified Chinese (zh) text beside
// the English: keep the three in step, with the same number of lines in the same order.
// This file is plain data: { date: 'YYYY-MM-DD', title, notes: [...], es: { title, notes }, zh: { title, notes } }.
export const UPDATES = [
  {
    date: '2026-12-25',
    title: 'Meet Ollie',
    notes: [
      'New hopper: Ollie, a hippie astronaut with daisies on his space suit. Invite him from the Bunkhouse.',
    ],
    es: {
      title: 'Conoce a Ollie',
      notes: [
        'Nuevo saltarín: Ollie, un astronauta hippie con margaritas en su traje espacial. Invítalo desde la cabaña.',
      ],
    },
    zh: {
      title: '认识奥利',
      notes: [
        '新伙伴：奥利，一位太空服上开着雏菊的嬉皮宇航员。去小木屋邀请他吧。',
      ],
    },
  },
  {
    date: '2026-12-23',
    title: 'Winter Wonderland',
    notes: [
      'Winter Wonderland is here until January 11! Find the glittering snowflake while you hop, and the road turns snowy for two minutes.',
      'Watch out for snowmen, penguins, polar bears, a charging mammoth and Santa’s sleigh.',
      'A new winter song for everyone, all sleigh bells and chimes. It’s playing on your farm now; change it in Settings if you like.',
      'Pick up Candy Canes and trade them for Comet, a Christmas Tree, an Ice Pond, Santa’s Cabin and more. Get them all and Santa Claus moves in!',
      'The Skating Rink has room for six. Hop onto the ice, then tap for a spinning jump.',
      'Captain Awesome has a pink bunny suit. It costs one Candy Cane.',
      'The Candy Cane Guitar: 20 Candy Canes, and any hopper can jam on it.',
      'Snow has settled on the farm, with a flurry now and then.',
    ],
    es: {
      title: 'País del invierno',
      notes: [
        '¡El País del invierno está aquí hasta el 11 de enero! Busca el copo de nieve reluciente mientras saltas y el camino se cubrirá de nieve durante dos minutos.',
        'Cuidado con los muñecos de nieve, los pingüinos, los osos polares, un mamut a la carga y el trineo de Papá Noel.',
        'Una nueva canción de invierno para todos, llena de cascabeles y campanas. Ya suena en tu granja; puedes cambiarla en Ajustes.',
        'Recoge bastones de caramelo y cámbialos por Cometa, un árbol de Navidad, un Estanque helado, la Cabaña de Papá Noel y más. ¡Consíguelo todo y Papá Noel se mudará!',
        'En la Pista de patinaje caben seis. Salta al hielo y toca para hacer un salto con giro.',
        'El Capitán Genial tiene un traje de conejito rosa. Cuesta un bastón de caramelo.',
        'La Guitarra de caramelo: 20 bastones de caramelo, y cualquier saltarín puede tocarla.',
        'La granja está cubierta de nieve, y de vez en cuando nieva con más fuerza.',
      ],
    },
    zh: {
      title: '冬日奇境',
      notes: [
        '冬日奇境来了，直到 1 月 11 日！跳跃时找到闪闪发光的雪花，道路就会下两分钟的雪。',
        '小心雪人、企鹅、北极熊、横冲直撞的猛犸象，还有圣诞老人的雪橇。',
        '送给所有人的冬日新歌，满是雪橇铃和钟声。农场里已经在播放了，想换的话可以去设置里改。',
        '收集拐杖糖，可以换彗星、圣诞树、冰雪池塘、圣诞老人的小屋等等。全部换到手，圣诞老人就会搬来！',
        '溜冰场能容纳六位。跳上冰面，再点一下就能旋转跳。',
        '超棒船长有一套粉色兔子装，只要一根拐杖糖。',
        '拐杖糖吉他：20 根拐杖糖，每个跳跳都能弹。',
        '农场铺满了雪，时不时还会下得更大。',
      ],
    },
  },
  {
    date: '2026-12-08',
    title: 'The Game Lounge',
    notes: [
      'The barn is now the Game Lounge. Tap it and your hopper hops over, goes in and sits down at a cosy games table by the fire.',
      'From the table, play Hearth & Highlands, a game of trading and building across a little island.',
      'Signed in on your farm, the table shows your Hearth & Highlands game in progress, and Continue takes you straight back to your seat.',
    ],
    es: {
      title: 'La Sala de juegos',
      notes: [
        'El granero ahora es la Sala de juegos. Tócalo y tu saltarín irá, entrará y se sentará a una acogedora mesa de juegos junto al fuego.',
        'Desde la mesa, juega a Hearth & Highlands, un juego de comerciar y construir en una pequeña isla.',
        'Con la sesión iniciada en tu granja, la mesa muestra tu partida de Hearth & Highlands en curso, y Continuar te lleva directo a tu asiento.',
      ],
    },
    zh: {
      title: '游戏室',
      notes: [
        '谷仓现在变成了游戏室。点一下，你的跳跳会跑过去走进门，在炉火旁温馨的游戏桌边坐下。',
        '在桌边就能玩 Hearth & Highlands，一款在小岛上交易和建造的游戏。',
        '在农场登录后，游戏桌会显示你正在进行的 Hearth & Highlands 对局，点“继续”就能直接回到你的座位。',
      ],
    },
  },
  {
    date: '2026-11-25',
    title: 'Harvest’s end',
    notes: [
      'The Pumpkin Harvest is over, so spooky sunflowers no longer grow on the road. Thanks for hopping!',
    ],
    es: {
      title: 'Fin de la cosecha',
      notes: [
        'La Cosecha de calabazas ha terminado, así que ya no crecen girasoles embrujados en el camino. ¡Gracias por saltar!',
      ],
    },
    zh: {
      title: '丰收结束',
      notes: [
        '南瓜丰收节结束了，路上不再长出闹鬼向日葵。谢谢你一起跳！',
      ],
    },
  },
  {
    date: '2026-11-10',
    title: 'Room to grow',
    notes: [
      'Two more fields to buy in More Land, out behind the farm: 1,000 sunflowers, then 2,000.',
      'Each one shows its sign once you own the field before it.',
    ],
    es: {
      title: 'Espacio para crecer',
      notes: [
        'Dos campos más para comprar en Más terreno, detrás de la granja: 1000 girasoles y luego 2000.',
        'Cada uno muestra su cartel cuando ya tienes el campo anterior.',
      ],
    },
    zh: {
      title: '更多空间',
      notes: [
        '“更多土地”里又有两块田地可以买，在农场后面：先是1000朵向日葵，然后是2000朵。',
        '买下前一块田地后，下一块的牌子才会出现。',
      ],
    },
  },
  {
    date: '2026-11-06',
    title: 'Sideways on a phone',
    notes: [
      'With a phone on its side, the Market, Fish Backpack and Fish Book show more at once, with less scrolling.',
      'Play Together no longer squeezes the Join button on sideways phones.',
      'Captain Awesome hops with two twangy guitar strings an octave apart, in tune in every key.',
    ],
    es: {
      title: 'El móvil en horizontal',
      notes: [
        'Con el móvil en horizontal, el Mercado, la Mochila de peces y el Libro de peces muestran más a la vez, con menos desplazamiento.',
        'Jugar juntos ya no aprieta el botón Unirme en móviles en horizontal.',
        'Capitán Genial salta con dos cuerdas de guitarra vibrantes a una octava, afinadas en cualquier tonalidad.',
      ],
    },
    zh: {
      title: '横着拿手机',
      notes: [
        '手机横屏时，集市、鱼背包和鱼类图鉴一次能显示更多内容，滚动更少。',
        '手机横屏时，一起玩窗口的加入按钮不再被挤压。',
        '超棒船长跳跃时弹出两根相差八度的清脆吉他弦，每个调都很和谐。',
      ],
    },
  },
  {
    date: '2026-11-05',
    title: 'Room to spread out',
    notes: [
      'With your screen sideways, Buddy Quests, Play Together and other windows now spread out left and right, so there is far less scrolling.',
      'The key button now opens a little piano: switch between Major and Minor, and the keys you own light up.',
    ],
    es: {
      title: 'Más espacio',
      notes: [
        'Con la pantalla en horizontal, las Misiones de amigos, Jugar juntos y otras ventanas se reparten ahora a izquierda y derecha, así que hay que desplazarse mucho menos.',
        'El botón de tonalidad abre ahora un pequeño piano: cambia entre Mayor y Menor, y las tonalidades que tienes se iluminan.',
      ],
    },
    zh: {
      title: '更宽敞的窗口',
      notes: [
        '横屏时，伙伴任务、一起玩等窗口现在左右分栏展开，几乎不用再滚动。',
        '调号按钮现在会打开一个小钢琴：可在大调和小调之间切换，已拥有的调会亮起来。',
      ],
    },
  },
  {
    date: '2026-11-04',
    title: 'Fishing to the music',
    notes: [
      'Fishing notes now follow what each song is really playing: kicks and claps for easy fish, the bass, melody and fills for harder ones.',
      'Each note you catch now plays the next note of an arpeggio on the chord the song is on, true to its key.',
      'A tap that comes just late for a note no longer costs you the next one too.',
      'Psy Farm has a melody all its own now, different in every part of the song, low under the floaty synths.',
      'Tap the Dance Square to dance there, or the DJ Booth to hop behind the decks, each with its own close-up camera.',
      'Buddy Quests show what each one pays, with a new Buddy Rewards window and an Invite a Buddy link.',
      'The Porch Swing is in the Market too, and two little bulbs keep faces bright for photos.',
      'Your room code now sits above the QR code, with a Copy button.',
      "The sunflower Buddy Quest now counts every pick on the team, yours or your Buddy's, and asks for 30.",
    ],
    es: {
      title: 'Pescar al ritmo de la música',
      notes: [
        'Las notas de pesca siguen ahora lo que suena en cada canción: bombos y palmas para los peces fáciles, y el bajo, la melodía y los redobles para los difíciles.',
        'Cada nota que atrapas toca ahora la siguiente nota de un arpegio sobre el acorde que suena, fiel a su tonalidad.',
        'Un toque que llega un poco tarde a una nota ya no te hace perder también la siguiente.',
        'Psy Farm tiene ahora una melodía propia, distinta en cada parte de la canción, grave bajo los sintetizadores.',
        'Toca la plaza de baile para bailar allí, o la cabina de DJ para ponerte a los platos, cada una con su propia cámara de cerca.',
        'Las Misiones de amigos muestran cuánto da cada una, con una nueva ventana de Premios de amigos y un enlace para invitar a un amigo.',
        'El columpio de porche también está en el Mercado, y dos bombillas mantienen las caras iluminadas para las fotos.',
        'Tu código de sala aparece ahora encima del código QR, con un botón para copiarlo.',
        'La misión de girasoles cuenta ahora todos los que recoge el equipo, tuyos o de tu amigo, y pide 30.',
      ],
    },
    zh: {
      title: '跟着音乐钓鱼',
      notes: [
        '钓鱼音符现在跟着每首歌真正的演奏：简单的鱼跟着底鼓和拍手，难的鱼加上贝斯、旋律和加花。',
        '每接住一个音符，都会弹出当前和弦琶音的下一个音，合乎调性。',
        '稍微点晚了一个音符，不会再连带错过下一个。',
        '迷幻农场有了专属旋律，歌曲每一段都不一样，低低地衬在飘渺的合成器下面。',
        '点舞蹈广场就能在那里跳舞，点 DJ 台就能跳到唱盘后面，各有专属的近景镜头。',
        '伙伴任务会显示每个任务的奖励，还新增了伙伴奖励窗口和“邀请伙伴”链接。',
        '集市里也能找到门廊秋千，两盏小灯泡让拍照时脸蛋更明亮。',
        '房间代码现在显示在二维码上方，还有复制按钮。',
        '向日葵伙伴任务现在会计算全队捡到的每一朵，你的或伙伴的都算，目标改为 30 朵。',
      ],
    },
  },
  {
    date: '2026-11-01',
    title: 'Fishing Mastery',
    notes: [
      'New in the Fish Book: Fishing Mastery! Catch every fish on a farm song to master it.',
      "Each fish now shows a badge for every song you've caught it on. Fish you've already caught count as Classic.",
      'Mastery earns a Dance Square for your farm, then a DJ Booth, an LED Dance Floor and a Festival Roof to go with it.',
      'The Fish Pond now has 29 levels, each unlocking one new fish or pond decoration. Your pond keeps everything it had.',
    ],
    es: {
      title: 'Maestría de pesca',
      notes: [
        'Nuevo en el Libro de peces: ¡Maestría de pesca! Pesca todos los peces con una canción de la granja para dominarla.',
        'Cada pez muestra ahora una insignia por cada canción con la que lo pescaste. Los peces que ya pescaste cuentan como Clásica.',
        'La maestría te da una Plaza de baile para tu granja, y luego una Cabina de DJ, una Pista LED y un Techo de festival.',
        'El estanque ahora tiene 29 niveles, y cada uno desbloquea un pez o un adorno. Tu estanque conserva todo lo que tenía.',
      ],
    },
    zh: {
      title: '钓鱼大师',
      notes: [
        '鱼类图鉴新增“钓鱼大师”！用一首农场音乐钓到所有的鱼，就能精通这首歌。',
        '每条鱼现在都会显示钓到它时的音乐徽章。之前钓到的鱼都算作经典。',
        '精通后可获得农场舞蹈广场，以及 DJ 台、LED 舞池和音乐节顶棚。',
        '鱼塘现在有 29 级，每级解锁一种新鱼或一件池塘装饰。你已有的都会保留。',
      ],
    },
  },
  {
    date: '2026-10-31',
    title: 'Lanterns in the redbud',
    notes: [
      'A redbud tree in full bloom now leans over the Sushi Bar, with bright lanterns that light it up after dark.',
      'Chef Salmón now gets around: he works the whole bar and takes strolls around the building.',
      'Warm LED panels now glow all around the Sushi Bar floor.',
      'Light up your nights! New in the Market: tiki torches, street lamps and lanterns (up to 10 of each) and campfires (up to 2).',
      'Missed a spooky sunflower? Another one grows further up the road.',
      'Two new songs for Hop Supporters: Farm House, a minimal house take at 125 BPM, and Psy Farm, psytrance at 144 BPM.',
      'Signed in and visiting a friend? Tap Back to my farm to head home.',
      'New: Buddy Quests! Team up with a Buddy for three fresh quests every day, each one worth a Buddy Token.',
      'Spend 10 Buddy Tokens to turn your swing into a porch swing for two.',
      'The Pond menu now shows the name of your pond, with a Change Style button once you have more than one.',
      'The farm view now follows you as you hop around, and zooms out to fit friends on the same screen.',
      'More sunflowers on the road, and the Sunny Roll now doubles them for the whole team.',
    ],
    es: {
      title: 'Faroles en el árbol de Judas',
      notes: [
        'Un árbol de Judas en plena flor se asoma ahora sobre la barra de sushi, con faroles brillantes que la iluminan de noche.',
        'El chef Salmón ya no se está quieto: trabaja por toda la barra y da paseos alrededor del local.',
        'Paneles LED cálidos brillan ahora en todo el borde del suelo de la barra de sushi.',
        '¡Ilumina tus noches! Nuevo en el Mercado: antorchas tiki, farolas y faroles (hasta 10 de cada uno) y fogatas (hasta 2).',
        '¿Se te escapó un girasol embrujado? Otro crecerá más adelante en el camino.',
        'Dos canciones nuevas para Hop Supporters: Farm House, house minimalista a 125 BPM, y Psy Farm, psytrance a 144 BPM.',
        '¿Visitas a un amigo con tu sesión iniciada? Toca Volver a mi granja para ir a casa.',
        '¡Nuevo: Misiones de amigos! Únete a un amigo para tres misiones cada día, y cada una vale una Ficha de Amigo.',
        'Gasta 10 Fichas de Amigo para convertir tu columpio en un columpio de porche para dos.',
        'El menú del estanque ahora lleva el nombre de tu estanque, con un botón Cambiar estilo si tienes más de uno.',
        'La vista de la granja ahora te sigue mientras saltas, y se aleja para que quepan los amigos en la misma pantalla.',
        'Más girasoles en el camino, y el Rollo soleado ahora los duplica para todo el equipo.',
      ],
    },
    zh: {
      title: '紫荆树上的灯笼',
      notes: [
        '一棵盛开的紫荆树如今探到寿司吧上方，明亮的灯笼在入夜后照亮四周。',
        '萨尔蒙主厨动起来了：他在吧台里忙前忙后，还会绕着店铺散步。',
        '寿司吧地面四周亮起了温暖的 LED 灯板。',
        '点亮你的夜晚！集市新增提基火把、路灯和铁灯笼（各最多 10 个），以及篝火（最多 2 个）。',
        '错过了闹鬼向日葵？前方的路上还会再长出一朵。',
        '跳跳支持者新增两首歌：农场浩室，125 BPM 的极简浩室；迷幻农场，144 BPM 的迷幻舞曲。',
        '已登录并在朋友的农场做客？点“回到我的农场”就能回家。',
        '新功能：伙伴任务！和伙伴一起完成每天三个新任务，每完成一个可得一枚伙伴币。',
        '花 10 枚伙伴币，把秋千升级成双人门廊秋千。',
        '池塘菜单现在显示你的池塘名称；拥有多种样式后，会出现“更换样式”按钮。',
        '农场视角现在会跟着你跳动，同屏朋友走远时还会自动拉远。',
        '路上的向日葵变多了，阳光卷现在能让全队路上的向日葵翻倍。',
      ],
    },
  },
  {
    date: '2026-10-30',
    title: 'The band takes the stage',
    notes: [
      'The Jam Stage now shows your real stage, right there on the farm.',
      'You and your friends squeeze on together. The more of you there are, the tighter it gets.',
      'Drag to look around the stage, pinch or scroll to zoom, and tap the target button to recenter.',
      'Guests can now hop on and off the stage whenever they like, and everyone sees who\'s up there.',
      'With a guest on the farm, the day starts with a 3, 2, 1 countdown.',
      'Jam Stage pads no longer get stuck playing one note.',
      'On a controller, hop up to the swing, pond, stage or Bunkhouse and press X to use it.',
      'The D-pad and stick now move through the buttons in every menu.',
      'New fish in the pond! Meet the Picklefish, Mud Muffin, Grandpa Whiskers, Banjofin, Tractortail and more. Fish you caught before have moved over too.',
      'A new building: the Sushi Bar, 50 sunflowers. Cook three fish into one of five kinds of sushi, and eat it (or feed a friend) to power up your next round.',
      'Say hola to Chef Salmón, the grizzly bear who runs the Sushi Bar, with fairy lights that glow after dark.',
      'The Fish Pond menu is wider, with its buttons in one row.',
      'Your catch now shows at the bottom of the screen, so it never gets cut off.',
      'Co-Op Hop: sunflowers and pumpkins are shared. Whoever picks one up, everyone gets it, and one spooky sunflower turns the farm for the whole team.',
      'The Spooky Organ now stands on the stage too.',
      'Playing on different devices, everyone now hears the tune together all the time, even side by side or on Bluetooth, and the hoppers bounce to the beat you hear.',
      'Friends on your farm now hear your real instrument, Spooky Organ included.',
      'Visiting a friend, your counters show your own sunflowers and pumpkins.',
      'Fishing rhythms now start on the 1 and last whole bars, with quarter, eighth and sixteenth notes each in their own colour and pattern.',
    ],
    es: {
      title: 'La banda sube al escenario',
      notes: [
        'El escenario de música ahora muestra tu escenario de verdad, ahí mismo en la granja.',
        'Tú y tus amigos os apretujáis juntos. Cuantos más seáis, más apretados estaréis.',
        'Arrastra para mirar el escenario, pellizca o usa la rueda para acercar, y toca la diana para recentrar.',
        'Los invitados ahora pueden subir y bajar del escenario cuando quieran, y todos ven quién está arriba.',
        'Con un invitado en la granja, el día empieza con una cuenta atrás: 3, 2, 1.',
        'Las teclas del escenario ya no se quedan atascadas tocando una nota.',
        'Con mando, salta hasta el columpio, el estanque, el escenario o la cabaña y pulsa X para usarlos.',
        'La cruceta y la palanca ahora recorren los botones de todos los menús.',
        '¡Peces nuevos en el estanque! Conoce al Pez pepinillo, la Magdalena de barro, el Abuelo Bigotes, la Aleta banjo, la Cola de tractor y más. Los peces que ya pescaste también se han mudado.',
        'Nuevo edificio: la barra de sushi, 50 girasoles. Cocina tres peces en uno de cinco tipos de sushi y cómelo (o dáselo a un amigo) para mejorar tu siguiente ronda.',
        'Saluda al chef Salmón, el oso pardo que lleva la barra de sushi, con guirnaldas de luces que brillan de noche.',
        'El menú del estanque es más ancho, con sus botones en una sola fila.',
        'Tu captura ahora aparece en la parte inferior de la pantalla, así nunca se corta.',
        'Salto cooperativo: girasoles y calabazas se comparten. Quien recoja uno, lo recibe todo el equipo, y un girasol embrujado transforma la granja para todos.',
        'El Órgano tenebroso ahora también está en el escenario.',
        'Al jugar en varios dispositivos, todos oís la música a la vez en todo momento, incluso lado a lado o con Bluetooth, y los saltarines botan al ritmo que oyes.',
        'Los amigos en tu granja ahora oyen tu instrumento de verdad, Órgano tenebroso incluido.',
        'De visita en la granja de un amigo, los contadores muestran tus propios girasoles y calabazas.',
        'Los ritmos de pesca ahora empiezan en el 1 y duran compases enteros, con negras, corcheas y semicorcheas de distinto color y dibujo.',
      ],
    },
    zh: {
      title: '乐队登台啦',
      notes: [
        '音乐舞台现在显示的就是你农场上那座真正的舞台。',
        '你和朋友们一起挤上台，人越多就越挤。',
        '拖动可环视舞台，双指或滚轮缩放，点准星按钮让视角归位。',
        '访客现在可以随时跳上或跳下舞台，大家都能看到谁在台上。',
        '有访客在农场时，新的一天会先倒数 3、2、1 再开始。',
        '音乐舞台的琴键不会再卡住一直响了。',
        '用手柄时，跳到秋千、鱼塘、舞台或小木屋旁按 X 就能使用。',
        '方向键和摇杆现在可以在所有菜单的按钮间移动。',
        '池塘来了新鱼！快认识腌黄瓜鱼、泥巴松饼鱼、胡须爷爷、班卓鳍、拖拉机尾等等。你以前钓到的鱼也一起换过来了。',
        '新建筑：寿司吧，50 朵向日葵。用三条鱼就能做成五种寿司之一，自己吃或喂给朋友，就能强化下一轮。',
        '快和寿司吧的灰熊主厨萨尔蒙打个招呼吧！吧台的串灯入夜后会亮起。',
        '鱼塘菜单变宽了，按钮都排成一行。',
        '钓到的鱼现在显示在屏幕下方，不会再被挡住了。',
        '合作跳跳：向日葵和南瓜大家共享。不管谁捡到，全队都能得到；一朵闹鬼向日葵会让全队的农场一起变样。',
        '阴森管风琴现在也摆在舞台上了。',
        '用不同设备一起玩时，大家现在随时都能同时听到音乐，坐在一起或用蓝牙耳机也一样，伙伴们也会跟着你听到的节拍跳动。',
        '农场上的朋友现在能听到你真正的乐器，阴森管风琴也一样。',
        '到朋友的农场做客时，计数器显示的是你自己的向日葵和南瓜。',
        '钓鱼节奏现在从第一拍开始，并以完整小节为单位，四分、八分和十六分音符各有自己的颜色和图案。',
      ],
    },
  },
  {
    date: '2026-10-29',
    title: 'A bigger farm and a brighter stage',
    notes: [
      'More Land: buy the field next door for 500 sunflowers to make your farm twice as big.',
      'The countryside around the farm: meadows, hills, a river, lakes, fields and rock gardens, different on every farm.',
      'Fish now go in your Fish Backpack. Sell them from the Fish Pond whenever you like.',
      'The Jam Stage lights glow at night, with spotlights on whoever is performing.',
      'New decorations: a disco ball (100) and the Big Jam Stage (200).',
      'Now and then a hopper puts on a show on the Jam Stage, and friends come to watch.',
      'Clouds in the sky while fishing and hopping.',
      'The Latency Helper is fixed, and it offers to help if fishing feels off beat.',
      'Hops sound just like your hopper on the Jam Stage.',
      'The hopper button shows your own hopper, in their colour.',
      'Twice as many fish to catch, and some only bite at night.',
      'Easier fish keep their taps right on the beat.',
      'New in the Decorations shop: Music. Buy a major or minor key for 50 sunflowers, and the farm tune and every hopper change key together.',
      'Hoppers sit on the swing now, and you can too: tap it, look around, then hop off with a backflip!',
      'A new hopper: Captain Awesome, a big-hearted guy with a white beard, a baseball cap and an acoustic guitar.',
      'The Decor Shop is now the Market, with its own button on the farm.',
      'The Pumpkin Harvest\'s last reward: trade for all three (the Pumpking, the Spooky Organ and the Glowing Goo pond) to unlock the Spooky Farm Song in the Jam Stage\'s new Jam tracks.',
      'A noticeboard on the farm shows what\'s on, with a countdown. Tap it to see the Pumpkin Harvest.',
      'Also in the Pumpkin Harvest: a Glowing Goo pond for 200 pumpkins. Switch your pond\'s style in the Fish Pond menu.',
      'New in the Pumpkin Harvest: the Spooky Organ, 500 pumpkins. Every hopper can play its grand pipe-organ sound on the Jam Stage.',
      'The Pumpkin Harvest, until November 8: pick up pumpkins on the spooky farm and trade 300 for the Pumpking. Tap the pumpkin by the co-op button to see yours.',
      'Happy Halloween! Five spooky decorations in the Market: a pumpkin patch, tombstones, a witch\'s cauldron, a friendly ghost and a spooky tree.',
      'Find the spooky sunflower while hopping: for two minutes the farm turns ghostly, with bats, ghosts, vampires and mummies, while the tune turns to a spooky organ in a Halloween scale and the rivers run with glowing ectoplasm.',
      'The Market\'s decorations are smaller, so more fit on the screen.',
      'A key button by the settings shows the song\'s key; tap it to switch between the keys you have.',
      'On the Jam Stage, major and minor keys have all eight notes in every row, from the key note up to its octave.',
      'Take photos! While fishing, on the swing or on the Jam Stage, the camera button snaps the farm to save or share.',
      'Every menu fits your screen.',
      'The farm buttons sit at the bottom right with Play on the end, or on the left with the new Left-handed mode.',
      'Sign in with Google before becoming a Hop Supporter, so your support is kept safe.',
      'This Updates page!'
    ],
    es: {
      title: 'Una granja más grande y un escenario más brillante',
      notes: [
        'Más terreno: compra el campo de al lado por 500 girasoles y tu granja será el doble de grande.',
        'El campo alrededor de la granja: praderas, colinas, un río, lagos, cultivos y jardines de rocas, distinto en cada granja.',
        'Los peces ahora van a tu Mochila de peces. Véndelos en el estanque cuando quieras.',
        'Las luces del escenario brillan de noche, con focos sobre quien esté actuando.',
        'Nuevos adornos: una bola de discoteca (100) y el Gran escenario (200).',
        'De vez en cuando un saltarín da un concierto en el escenario, y otros vienen a verlo.',
        'Nubes en el cielo al pescar y al saltar.',
        'El Ayudante de latencia está arreglado, y se ofrece a ayudar si al pescar vas fuera de ritmo.',
        'Los saltos suenan igual que tu saltarín en el escenario.',
        'El botón de saltarín muestra al tuyo, en su color.',
        'El doble de peces para pescar, y algunos solo pican de noche.',
        'Los peces más fáciles mantienen los toques justo en el ritmo.',
        'Nuevo en la tienda de decoraciones: Música. Compra una tonalidad mayor o menor por 50 girasoles y la canción y todos los saltarines cambian de tono juntos.',
        'Los saltarines ahora se sientan en el columpio, y tú también: tócalo, mira a tu alrededor y bájate con una voltereta hacia atrás.',
        'Un nuevo saltarín: Capitán Genial, un tipo de gran corazón con barba blanca, gorra de béisbol y guitarra acústica.',
        'La tienda de adornos ahora es el Mercado, con su propio botón en la granja.',
        'La última recompensa de la Cosecha de calabazas: cambia los tres (el Rey Calabaza, el Órgano tenebroso y el estanque de baba brillante) para desbloquear la Canción de la granja embrujada en las nuevas Pistas del escenario.',
        'Un tablón de anuncios en la granja muestra lo que pasa, con una cuenta atrás. Tócalo para ver la Cosecha de calabazas.',
        'También en la Cosecha de calabazas: un estanque de baba brillante por 200 calabazas. Cambia el estilo de tu estanque en el menú del Estanque.',
        'Nuevo en la Cosecha de calabazas: el Órgano tenebroso, por 500 calabazas. Todos los saltarines pueden tocar su gran sonido de órgano en el escenario.',
        'La Cosecha de calabazas, hasta el 8 de noviembre: recoge calabazas en la granja embrujada y cambia 300 por el Rey Calabaza. Toca la calabaza junto al botón cooperativo para ver las tuyas.',
        '¡Feliz Halloween! Cinco adornos espeluznantes en el Mercado: calabazas, lápidas, un caldero de bruja, un fantasma amistoso y un árbol tenebroso.',
        'Busca el girasol embrujado mientras saltas: durante dos minutos la granja se vuelve fantasmal, con murciélagos, fantasmas, vampiros y momias, mientras la melodía pasa a un órgano tenebroso en una escala de Halloween y los ríos se llenan de ectoplasma brillante.',
        'Los adornos del Mercado son más pequeños, para que quepan más en la pantalla.',
        'Un botón junto a los ajustes muestra la tonalidad de la canción; tócalo para cambiar entre las que tienes.',
        'En el escenario, las escalas mayores y menores tienen las ocho notas en cada fila, de la tónica hasta su octava.',
        '¡Toma fotos! Mientras pescas, en el columpio o en el escenario, el botón de la cámara retrata la granja para guardarla o compartirla.',
        'Todos los menús caben en tu pantalla.',
        'Los botones de la granja están abajo a la derecha, con Jugar al final, o a la izquierda con el nuevo Modo zurdo.',
        'Inicia sesión con Google antes de hacerte Hop Supporter, para que tu apoyo quede a salvo.',
        '¡Esta página de Novedades!'
      ]
    },
    zh: {
      title: '更大的农场，更亮的舞台',
      notes: [
        '更多土地：花 500 朵向日葵买下隔壁的田地，农场变成两倍大。',
        '农场周围的乡间：草地、山丘、小河、湖泊、田地和岩石花园，每个农场都不一样。',
        '钓到的鱼现在会放进鱼背包，可以随时在鱼塘卖掉。',
        '音乐舞台的灯在夜里会发光，聚光灯照着正在表演的伙伴。',
        '新装饰：迪斯科球（100）和大音乐舞台（200）。',
        '时不时会有伙伴上台表演，其他伙伴也会来看。',
        '钓鱼和跳跳时，天上有了云朵。',
        '延迟助手修好了，钓鱼节奏没对上时它还会主动来帮忙。',
        '跳跃的声音和你的伙伴在舞台上的声音一模一样。',
        '伙伴按钮会显示你自己的伙伴和它的颜色。',
        '可以钓的鱼多了一倍，有些只在夜里咬钩。',
        '比较简单的鱼，节拍都正好落在拍子上。',
        '装饰品商店新增“音乐”：花 50 朵向日葵买一个新的大调或小调，农场乐曲和所有伙伴的声音一起换调。',
        '伙伴们现在会坐上秋千，你也可以：点一下秋千，四处看看，再来个后空翻跳下来！',
        '新伙伴：超棒船长，留着白胡子、戴着棒球帽、背着木吉他的热心大叔。',
        '装饰商店改名为集市，在农场上有了自己的按钮。',
        '南瓜丰收节的最后奖励：换齐三样（南瓜王、阴森管风琴和发光黏液池塘），就能在音乐舞台新的伴奏曲目里解锁闹鬼农场歌曲。',
        '农场上新增公告板，显示正在进行的活动和倒计时。点它就能看到南瓜丰收节。',
        '南瓜丰收节还有：发光黏液池塘，200 个南瓜。在鱼塘菜单里切换池塘样式。',
        '南瓜丰收节新增：阴森管风琴，500 个南瓜。所有伙伴都能在音乐舞台上弹奏它宏伟的管风琴声。',
        '南瓜丰收节，持续到 11 月 8 日：在闹鬼农场上捡南瓜，用 300 个换南瓜王。点合作按钮旁边的南瓜看看你有多少。',
        '万圣节快乐！集市里新增五件怪怪的装饰：南瓜地、墓碑、女巫坩埚、友好的幽灵和怪树。',
        '跳跃时找找闹鬼向日葵：农场会闹鬼两分钟，有蝙蝠、幽灵、吸血鬼和木乃伊，音乐也变成万圣节音阶的阴森管风琴，河水变成发光的绿色灵质。',
        '集市里的装饰变小了，屏幕上能放下更多。',
        '设置旁边的新按钮显示歌曲的调，点一下就能在你拥有的调之间切换。',
        '音乐舞台上，大调和小调每一行都有完整的八个音，从主音一直到高八度。',
        '可以拍照啦！钓鱼、荡秋千或在音乐舞台上时，点相机按钮拍下农场，保存或分享。',
        '所有菜单都能放进你的屏幕。',
        '农场按钮移到了右下角，开始按钮在最边上；打开新的左手模式就会放到左边。',
        '成为跳跳支持者前先用 Google 登录，让你的支持更安全。',
        '这个“更新”页面！'
      ]
    }
  },
  {
    date: '2026-10-28',
    title: 'Hop Supporters, nights on the farm and new friends',
    notes: [
      'Become a Hop Supporter for $5: DJ Ribbit, Moonbun, a supporter heart and a drum and bass farm song.',
      'The farm has a day: sunsets, moonlit nights, torches round the pond and fireflies.',
      'Sign in with Google to save your farm and play on any device.',
      'New hoppers: Spicy Spider, Lyla, Carla and Sir Racha.',
      'Every hopper has a voice of their own, in tune with the music.',
      'Bigger fish bring trickier rhythms, all the way up to sixteenth notes.',
      'A closer fishing camera you can turn, tilt and zoom.',
      'Rhythm latency settings and a Latency Helper for well-timed taps.',
      'A Song slider on the Jam Stage, to hear just the instruments.',
      'Your sunflower glows after dark so you never lose your hopper.',
      'Softer shadows, and a Credits section in Settings.'
    ],
    es: {
      title: 'Hop Supporters, noches en la granja y nuevos amigos',
      notes: [
        'Hazte Hop Supporter por 5 $: DJ Ribbit, Conejita Luna, un corazón de apoyo y una canción de drum and bass.',
        'La granja tiene su día: atardeceres, noches de luna, antorchas junto al estanque y luciérnagas.',
        'Inicia sesión con Google para guardar tu granja y jugar en cualquier dispositivo.',
        'Nuevos saltarines: Araña Picante, Lyla, Carla y Sir Racha.',
        'Cada saltarín tiene su propia voz, afinada con la música.',
        'Los peces más grandes traen ritmos más difíciles, hasta semicorcheas.',
        'Una cámara de pesca más cercana que puedes girar, inclinar y acercar.',
        'Ajustes de latencia del ritmo y un Ayudante de latencia para acertar los toques.',
        'Un control de Canción en el escenario, para oír solo los instrumentos.',
        'Tu girasol brilla de noche para que nunca pierdas a tu saltarín.',
        'Sombras más suaves y una sección de Créditos en Ajustes.'
      ]
    },
    zh: {
      title: '跳跳支持者、农场之夜和新朋友',
      notes: [
        '花 5 美元成为跳跳支持者：DJ 呱呱、月亮兔、支持者爱心，还有鼓打贝斯版农场音乐。',
        '农场有了白天和黑夜：日落、月夜、鱼塘边的火把和萤火虫。',
        '用 Google 登录，保存你的农场，在任何设备上玩。',
        '新伙伴：辣辣蜘蛛、莱拉、卡拉和是拉差。',
        '每个伙伴都有自己的声音，和音乐同一个调。',
        '鱼越大，节奏越难，最难到十六分音符。',
        '更近的钓鱼镜头，可以转动、倾斜和缩放。',
        '节奏延迟设置和延迟助手，让点击更准。',
        '音乐舞台上的“音乐”滑块，只听乐器的声音。',
        '你的向日葵在夜里会发光，再也不会找不到你的伙伴。',
        '更柔和的影子，设置里还有“制作”一栏。'
      ]
    }
  },
  {
    date: '2026-10-27',
    title: 'A home of its own, and friends',
    notes: [
      'Farm Hop moved to its own home: farmhop.fun!',
      'Play with friends on their own phones and computers: on your farm, on the Jam Stage and in Co-Op Hop.',
      'Join a friend with a room code.',
      'More players on one screen with extra controllers or a keyboard.',
      'Hop your hopper around the farm between rounds.',
      'Go fishing at the Fish Pond, reeling in to the music, and fill your Fish Book.',
      'A Farm Buildings menu, and Betty Lou gives farm tips.',
      'A full screen button.'
    ],
    es: {
      title: 'Un hogar propio, y amigos',
      notes: [
        '¡Farm Hop se mudó a su propio hogar: farmhop.fun!',
        'Juega con amigos desde sus propios teléfonos y ordenadores: en tu granja, en el escenario y en el Salto cooperativo.',
        'Únete a un amigo con un código de sala.',
        'Más jugadores en una pantalla con mandos extra o un teclado.',
        'Mueve a tu saltarín por la granja entre rondas.',
        'Pesca en el estanque recogiendo el sedal al ritmo de la música, y llena tu Libro de peces.',
        'Un menú de Edificios de la granja, y Betty Lou da consejos.',
        'Un botón de pantalla completa.'
      ]
    },
    zh: {
      title: '有了自己的家，还有朋友',
      notes: [
        'Farm Hop 搬进了自己的家：farmhop.fun！',
        '和朋友用他们自己的手机和电脑一起玩：在你的农场、音乐舞台和合作跳跳里。',
        '输入房间代码加入朋友。',
        '多加手柄或键盘，一块屏幕上就能多人一起玩。',
        '回合之间可以带着你的伙伴在农场里跳来跳去。',
        '去鱼塘钓鱼，跟着音乐收线，填满你的鱼类图鉴。',
        '新增“农场建筑”菜单，贝蒂·露还会给你农场小贴士。',
        '全屏按钮。'
      ]
    }
  },
  {
    date: '2026-10-26',
    title: 'The Jam Stage and Co-Op Hop',
    notes: [
      'Build the Jam Stage and play your hopper like an instrument, or the drums.',
      'Jam together with phones as extra instruments.',
      'Co-Op Hop: hop the road with a friend, on one screen or split in two.',
      'The farm is twice as big, with Decorate mode and a decorations shop.',
      'Start with Betty Lou and invite the others from the Bunkhouse.',
      'A Graphics setting, and much smoother play.'
    ],
    es: {
      title: 'El escenario y el Salto cooperativo',
      notes: [
        'Construye el escenario y toca a tu saltarín como un instrumento, o la batería.',
        'Toca en grupo con teléfonos como instrumentos extra.',
        'Salto cooperativo: salta el camino con un amigo, en una pantalla o dividida en dos.',
        'La granja es el doble de grande, con modo Decorar y una tienda de adornos.',
        'Empieza con Betty Lou e invita a los demás desde la cabaña.',
        'Un ajuste de Gráficos, y el juego va mucho más fluido.'
      ]
    },
    zh: {
      title: '音乐舞台和合作跳跳',
      notes: [
        '建好音乐舞台，把你的伙伴当乐器来演奏，也可以打鼓。',
        '用手机当额外的乐器，一起合奏。',
        '合作跳跳：和朋友一起闯马路，同一屏幕或分屏都可以。',
        '农场变成两倍大，还有装饰模式和装饰品商店。',
        '一开始只有贝蒂·露，其他伙伴从小木屋邀请进来。',
        '新增“画质”设置，游戏流畅多了。'
      ]
    }
  },
  {
    date: '2026-10-25',
    title: 'Settings and the Bunkhouse',
    notes: [
      'A Settings menu with language and volume.',
      'Build the Bunkhouse and meet Tuko the fox.',
      'Drag and zoom to look around the farm.',
      'A new camera that follows behind your hopper on the road.'
    ],
    es: {
      title: 'Ajustes y la cabaña',
      notes: [
        'Un menú de Ajustes con idioma y volumen.',
        'Construye la cabaña y conoce a Tuko el zorro.',
        'Arrastra y acerca para mirar por la granja.',
        'Una nueva cámara que sigue a tu saltarín por detrás en el camino.'
      ]
    },
    zh: {
      title: '设置和小木屋',
      notes: [
        '设置菜单，可以调语言和音量。',
        '建好小木屋，认识小狐狸图科。',
        '拖动和缩放，在农场里四处看看。',
        '新镜头：在马路上跟在你的伙伴身后。'
      ]
    }
  },
  {
    date: '2026-10-23',
    title: "Betty Lou's Farm Hop",
    notes: [
      "A new name: Betty Lou's Farm Hop!",
      'Rounded, toy-like hoppers and a whole new look for the farm.',
      'A farm to come home to between rounds, with the Fish Pond.',
      'An 8-bit bluegrass soundtrack.',
      'The sun goes down as you hop, and a stampede of bulls to dodge.',
      'Every hopper has their own hop sound.'
    ],
    es: {
      title: "Betty Lou's Farm Hop",
      notes: [
        "¡Un nuevo nombre: Betty Lou's Farm Hop!",
        'Saltarines redondeados como juguetes y un aspecto totalmente nuevo.',
        'Una granja a la que volver entre rondas, con el estanque.',
        'Una banda sonora de bluegrass de 8 bits.',
        'El sol se pone mientras saltas, y una estampida de toros que esquivar.',
        'Cada saltarín tiene su propio sonido al saltar.'
      ]
    },
    zh: {
      title: "Betty Lou's Farm Hop",
      notes: [
        "新名字：Betty Lou's Farm Hop！",
        '圆滚滚、像玩具一样的伙伴，农场焕然一新。',
        '回合之间可以回农场，还有鱼塘。',
        '8 位元蓝草风格的配乐。',
        '跳着跳着太阳就落山了，还有一群公牛要躲开。',
        '每个伙伴都有自己的跳跃声。'
      ]
    }
  },
  {
    date: '2026-10-15',
    title: 'Controllers',
    notes: [
      'Play with a controller: the d-pad or stick to hop.'
    ],
    es: {
      title: 'Mandos',
      notes: [
        'Juega con un mando: la cruceta o el stick para saltar.'
      ]
    },
    zh: {
      title: '手柄',
      notes: [
        '可以用手柄玩：方向键或摇杆来跳。'
      ]
    }
  },
  {
    date: '2026-10-14',
    title: 'The very first hop',
    notes: [
      "Betty Lou's very first hop across the farm roads!",
      'Pick sunflowers, and dodge geese, combine harvesters and crop dusters.',
      'Choose your hopper: Betty Lou, Axolotl Princess, Catstar or LeafWish.'
    ],
    es: {
      title: 'El primerísimo salto',
      notes: [
        '¡El primerísimo salto de Betty Lou por los caminos de la granja!',
        'Recoge girasoles y esquiva gansos, cosechadoras y avionetas fumigadoras.',
        'Elige tu saltarín: Betty Lou, Princesa Ajolote, Catstar o LeafWish.'
      ]
    },
    zh: {
      title: '第一跳',
      notes: [
        '贝蒂·露第一次跳过农场的马路！',
        '摘向日葵，躲开大鹅、联合收割机和农用飞机。',
        '选择你的伙伴：贝蒂·露、六角恐龙公主、星星猫或许愿叶。'
      ]
    }
  }
];
