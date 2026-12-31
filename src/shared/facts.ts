export type FactCategoryId =
  | 'ANGKASA'
  | 'HAIWAN'
  | 'SEJARAH'
  | 'SAINS'
  | 'TEKNOLOGI'
  | 'ALAM'
  | 'PSIKOLOGI'
  | 'MISTERI';

export interface InterestingFact {
  id: string;
  category: FactCategoryId;
  categoryLabel: string;
  title: string;
  content: string;
  accentHex: string;
}

export const FACT_REWARD_DURATION_SECONDS = 30;
export const GOOD_BOX_FACT_SESSIONS_REQUIRED = 5;

export const INTERESTING_FACTS: InterestingFact[] = [
  // ANGKASA
  {
    id: 'space_venus_day',
    category: 'ANGKASA',
    categoryLabel: 'Angkasa',
    title: 'Sehari di Zuhrah Lebih Panjang Dari Setahunnya',
    content:
      'Planet Zuhrah berputar sangat perlahan pada paksinya sehingga mengambil masa kira-kira 243 hari Bumi untuk satu putaran penuh. Sebaliknya, Zuhrah hanya memerlukan sekitar 225 hari Bumi untuk mengelilingi Matahari sekali — bermakna satu hari di sana lebih lama daripada satu tahunnya sendiri.',
    accentHex: '#a78bfa',
  },
  {
    id: 'space_neutron_star',
    category: 'ANGKASA',
    categoryLabel: 'Angkasa',
    title: 'Sesudu Bintang Neutron Seberat Gunung',
    content:
      'Bintang neutron ialah teras runtuh bintang gergasi selepas letupan supernova. Ketumpatannya amat melampau sehinggakan hanya satu sudu teh bahan daripada bintang neutron boleh mempunyai jisim melebihi beberapa ratus juta tan di Bumi.',
    accentHex: '#818cf8',
  },
  {
    id: 'space_silent_vacuum',
    category: 'ANGKASA',
    categoryLabel: 'Angkasa',
    title: 'Angkasa Lepas Benar-Benar Sunyi',
    content:
      'Gelombang bunyi memerlukan medium seperti udara, air atau pepejal untuk bergerak. Kerana angkasa lepas hampir merupakan vakum penuh tanpa atmosfera, bunyi letupan atau perlanggaran besar di sana langsung tidak dapat didengari oleh telinga manusia.',
    accentHex: '#c084fc',
  },

  // HAIWAN
  {
    id: 'animal_octopus_hearts',
    category: 'HAIWAN',
    categoryLabel: 'Haiwan',
    title: 'Sotong Kurita Memiliki Tiga Jantung',
    content:
      'Sotong kurita mempunyai tiga jantung dan darah berwarna biru berasaskan kuprum yang dipanggil hemocyanin. Dua jantung mengepam darah ke insang, manakala jantung ketiga mengepam ke seluruh badan — dan jantung utama itu berhenti berdegup sebentar ketika sotong sedang berenang.',
    accentHex: '#38bdf8',
  },
  {
    id: 'animal_crow_memory',
    category: 'HAIWAN',
    categoryLabel: 'Haiwan',
    title: 'Burung Gagak Boleh Mengingat Wajah Manusia',
    content:
      'Kajian sains menunjukkan burung gagak mempunyai daya ingatan sosial yang luar biasa. Ia mampu mengenali wajah manusia tertentu selama bertahun-tahun, membezakan antara individu yang ramah dan mengancam, malah menyampaikan maklumat tersebut kepada gagak lain di kumpulannya.',
    accentHex: '#94a3b8',
  },
  {
    id: 'animal_shark_older_trees',
    category: 'HAIWAN',
    categoryLabel: 'Haiwan',
    title: 'Jerung Lebih Tua Daripada Pokok',
    content:
      'Fosil menunjukkan nenek moyang jerung telah wujud di lautan Bumi sekitar 450 juta tahun lalu. Pokok pertama pula hanya muncul di daratan kira-kira 350 juta tahun lalu — bermakna jerung telah berenang di lautan seratus juta tahun sebelum hutan pertama tumbuh.',
    accentHex: '#2dd4bf',
  },

  // SEJARAH
  {
    id: 'history_library_alexandria',
    category: 'SEJARAH',
    categoryLabel: 'Sejarah',
    title: 'Perpustakaan Alexandria Mengumpul Semua Skrol',
    content:
      'Pada zaman kegemilangan Mesir purba, pemerintah Alexandria memerintahkan supaya setiap kapal yang berlabuh menyerahkan sebarang skrol yang dibawa. Juru tulis akan menyalin teks itu untuk simpanan perpustakaan dan memulangkan salinan tersebut kepada pemilik asalnya.',
    accentHex: '#f59e0b',
  },
  {
    id: 'history_short_war',
    category: 'SEJARAH',
    categoryLabel: 'Sejarah',
    title: 'Perang Terpendek Dalam Sejarah Berlangsung 38 Minit',
    content:
      'Perang Anglo-Zanzibar pada 27 Ogos 1896 diiktiraf sebagai konflik ketenteraan paling singkat dalam sejarah moden. Pertempuran itu berakhir hanya dalam lingkungan 38 hingga 45 minit selepas istana Zanzibar menyerah kalah.',
    accentHex: '#fbbf24',
  },
  {
    id: 'history_melaka_port',
    category: 'SEJARAH',
    categoryLabel: 'Sejarah',
    title: 'Pelabuhan Melaka Pernah Dituturkan 84 Bahasa',
    content:
      'Catatan pengembara Portugis Tomé Pires merekodkan bahawa pada awal abad ke-16, Pelabuhan Melaka sangat kosmopolitan sehingga sebanyak 84 bahasa berbeza didengari setiap hari daripada pedagang Arab, India, China, Jawa dan Eropah.',
    accentHex: '#d4af37',
  },

  // SAINS
  {
    id: 'science_honey_never_spoils',
    category: 'SAINS',
    categoryLabel: 'Sains',
    title: 'Madu Asli Tidak Pernah Rosak',
    content:
      'Ahli arkeologi pernah menemui balang madu berusia lebih 3,000 tahun di makam Mesir purba yang masih boleh dimakan. Kandungan air yang sangat rendah, sifat berasid dan hidrogen peroksida semula jadi menjadikan bakteria hampir mustahil membiak di dalamnya.',
    accentHex: '#eab308',
  },
  {
    id: 'science_lightning_hot',
    category: 'SAINS',
    categoryLabel: 'Sains',
    title: 'Kilat Lebih Panas Daripada Permukaan Matahari',
    content:
      'Satu panahan kilat boleh memanaskan udara di sekelilingnya sehingga kira-kira 30,000 darjah Celsius dalam sekelip mata — hampir lima kali lebih panas daripada permukaan Matahari. Pengembangan udara yang terlalu pantas inilah yang menghasilkan bunyi guruh.',
    accentHex: '#facc15',
  },
  {
    id: 'science_water_triple_point',
    category: 'SAINS',
    categoryLabel: 'Sains',
    title: 'Air Boleh Mendidih dan Membeku Serentak',
    content:
      'Dalam fizik, terdapat keadaan khas yang dinamakan titik tigaan (triple point). Pada suhu 0.01°C dan tekanan atmosfera yang sangat rendah, air wujud serentak sebagai ais pepejal, cecair dan wap air dalam keseimbangan sempurna.',
    accentHex: '#60a5fa',
  },

  // TEKNOLOGI
  {
    id: 'tech_first_bug',
    category: 'TEKNOLOGI',
    categoryLabel: 'Teknologi',
    title: 'Asal Istilah "Bug" Komputer Sebenar',
    content:
      'Pada tahun 1947, jurutera komputer termasuk Grace Hopper menemui seekor rama-rama yang terperangkap di dalam geganti mesin Harvard Mark II sehingga menyebabkan ralat. Mereka menampal serangga itu dalam buku log dengan nota: "Kes pertama bug sebenar ditemui."',
    accentHex: '#34d399',
  },
  {
    id: 'tech_apollo_memory',
    category: 'TEKNOLOGI',
    categoryLabel: 'Teknologi',
    title: 'Komputer Apollo 11 Lebih Kecil Dari Telefon Moden',
    content:
      'Komputer pandu arah yang membawa manusia ke Bulan pada 1969 hanya memiliki sekitar 72 kilobait ingatan kekal dan 4 kilobait RAM. Telefon pintar moden biasa mempunyai lebih daripada sejuta kali ganda kapasiti ingatan tersebut.',
    accentHex: '#22d3ee',
  },
  {
    id: 'tech_qwerty_design',
    category: 'TEKNOLOGI',
    categoryLabel: 'Teknologi',
    title: 'Susunan Papan Kekunci QWERTY Berusia Lebih 150 Tahun',
    content:
      'Susunan kekunci QWERTY direka oleh Christopher Latham Sholes pada tahun 1870-an untuk memisahkan pasangan huruf yang kerap ditaip bersama. Tujuannya supaya palang besi mesin taip mekanikal tidak mudah tersangkut apabila pengguna menaip laju.',
    accentHex: '#10b981',
  },

  // ALAM SEMULA JADI
  {
    id: 'nature_tree_network',
    category: 'ALAM',
    categoryLabel: 'Alam Semula Jadi',
    title: 'Pokok Di Hutan Saling Berhubung Di Bawah Tanah',
    content:
      'Melalui jaringan kulat halus yang dikenali sebagai mikoriza, akar pokok di dalam hutan boleh bertukar nutrien dan menghantar isyarat kimia amaran apabila terdapat serangan serangga atau kekeringan tanah.',
    accentHex: '#4ade80',
  },
  {
    id: 'nature_rain_petrichor',
    category: 'ALAM',
    categoryLabel: 'Alam Semula Jadi',
    title: 'Bau Hujan Pertama Mempunyai Nama Khas',
    content:
      'Aroma segar yang terhidu apabila titisan hujan menyentuh tanah kering dikenali sebagai "petrichor". Ia terhasil daripada gabungan minyak semula jadi tumbuhan dan sebatian geosmin yang dibebaskan oleh bakteria tanah ke udara.',
    accentHex: '#2dd4bf',
  },
  {
    id: 'nature_bamboo_speed',
    category: 'ALAM',
    categoryLabel: 'Alam Semula Jadi',
    title: 'Buluh Boleh Tumbuh Hampir Satu Meter Sehari',
    content:
      'Beberapa spesies buluh diiktiraf sebagai tumbuhan paling cepat membesar di dunia. Di bawah keadaan kelembapan dan cahaya matahari optimum, batangnya mampu memanjang sehingga sekitar 91 sentimeter dalam tempoh 24 jam sahaja.',
    accentHex: '#84cc16',
  },

  // PSIKOLOGI
  {
    id: 'psych_zeigarnik',
    category: 'PSIKOLOGI',
    categoryLabel: 'Psikologi',
    title: 'Minda Lebih Mengingati Tugasan Yang Belum Selesai',
    content:
      'Kesan Zeigarnik menjelaskan mengapa manusia lebih kerap teringat kerja atau misteri yang masih tergantung berbanding perkara yang telah diselesaikan. Ahli psikologi Bluma Zeigarnik mendapati ini pertama kali melalui pelayan restoran yang hanya ingat pesanan belum dibayar.',
    accentHex: '#f472b6',
  },
  {
    id: 'psych_doorway_effect',
    category: 'PSIKOLOGI',
    categoryLabel: 'Psikologi',
    title: 'Mengapa Kita Terlupa Apabila Melintasi Pintu',
    content:
      'Pernah masuk ke bilik lain lalu lupa apa yang mahu diambil? Fenomena ini digelar "Kesan Pintu". Apabila persekitaran berubah mendadak, otak menganggap satu episod tamat dan memulakan ruang memori baharu bagi konteks baharu.',
    accentHex: '#e879f9',
  },
  {
    id: 'psych_music_chill',
    category: 'PSIKOLOGI',
    categoryLabel: 'Psikologi',
    title: 'Muzik Boleh Merangsang Otak Sama Seperti Ganjaran',
    content:
      'Apabila mendengar lagu yang menyentuh emosi atau detik muzik yang mengejutkan, otak melepaskan dopamin — bahan kimia yang berkait dengan rasa puas dan tumpuan. Sebab itulah muzik yang sesuai meningkatkan pengalaman bermain permainan misteri.',
    accentHex: '#fb7185',
  },

  // MISTERI DUNIA BERASASKAN FAKTA
  {
    id: 'mystery_sailing_stones',
    category: 'MISTERI',
    categoryLabel: 'Misteri Dunia',
    title: 'Batu "Bergerak Sendiri" Di Death Valley',
    content:
      'Selama puluhan tahun, batu berat di Racetrack Playa kelihatan meluncur sendiri meninggalkan jejak panjang di atas padang garam. Pada 2014, penyelidik akhirnya merakam puncanya: lapisan ais tipis di waktu malam yang cair sedikit lalu ditolak oleh angin perlahan.',
    accentHex: '#ef4444',
  },
  {
    id: 'mystery_bloop_sound',
    category: 'MISTERI',
    categoryLabel: 'Misteri Dunia',
    title: 'Bunyi Misteri Lautan "The Bloop"',
    content:
      'Pada 1997, mikrofon bawah laut mengesan bunyi frekuensi rendah yang sangat kuat di Lautan Pasifik sehingga pelbagai teori timbul. Selepas bertahun-tahun siasatan, saintis NOAA mengesahkan bunyi itu berasal daripada retakan ais glasier gergasi di Antartika.',
    accentHex: '#f87171',
  },
  {
    id: 'mystery_voynich',
    category: 'MISTERI',
    categoryLabel: 'Misteri Dunia',
    title: 'Manuskrip Voynich Yang Masih Belum Terurai',
    content:
      'Ditulis sekitar awal abad ke-15 menggunakan sistem tulisan tidak dikenali dan dipenuhi ilustrasi tumbuhan aneh serta carta bintang, Manuskrip Voynich kekal menjadi salah satu buku paling misteri. Ujian karbon mengesahkan dakwat dan kulitnya benar-benar tulen dari zaman pertengahan.',
    accentHex: '#fb923c',
  },
];

export function getFactById(factId: string): InterestingFact | undefined {
  return INTERESTING_FACTS.find((f) => f.id === factId);
}
