import type { RoleId } from './types.ts';

/**
 * Data cerita & maklumat karakter untuk semua Basic Roles.
 * Fail ini sengaja diasingkan daripada logik permainan supaya cerita
 * boleh dikemas kini dengan mudah pada bila-bila masa tanpa menjejaskan mekanik.
 */
export interface RoleLoreEntry {
  id: RoleId;
  roleName: string;
  teamLabel: string;
  teamTone: 'GOOD' | 'EVIL' | 'NEUTRAL';
  characterStory: string;
  backgroundHistory: string;
  residence: string;
  personality: string;
  specialAbilities: string;
  strengths: string[];
  weaknesses: string[];
  howToPlay: string[];
  strategies: string[];
  winningConditions: string;
  specialInteractions: string[];
}

export const ROLE_LORE_ENTRIES: Record<RoleId, RoleLoreEntry> = {
  PEMBUNUH: {
    id: 'PEMBUNUH',
    roleName: 'Pembunuh',
    teamLabel: 'Pasukan Jahat',
    teamTone: 'EVIL',
    characterStory:
      'Di sebalik kabus tebal Kampung Ravencrest, seorang pemburu bertopeng melangkah tanpa meninggalkan bunyi tapak kaki. Setiap malam purnama, dia memilih satu nama daripada daftar rahsia kampung sebelum lesap ke dalam kegelapan sebelum kokokan ayam pertama.',
    backgroundHistory:
      'Dahulu dia ialah bekas pengawal sempadan yang dikhianati oleh majlis kampung ketika serangan malam bertahun lalu. Selepas dianggap mati di hutan utara, dia kembali dengan dendam dingin dan mengetahui setiap lorong rahsia di bawah rumah penduduk.',
    residence: 'Pondok runtuh di tepi Hutan Kabut Hitam, sempadan utara kampung.',
    personality: 'Tenang, licik, sabar memerhati, pandai menyembunyikan niat sebenar di sebalik tutur kata sopan.',
    specialAbilities:
      'Pada setiap malam (Langkah 1), Pembunuh memilih seorang pemain yang masih hidup untuk diserang. Jika sasaran itu tidak dilindungi oleh Doktor, sasaran akan tersingkir menjelang pagi.',
    strengths: [
      'Memiliki kuasa serangan langsung setiap malam untuk mengecilkan bilangan pemain hidup.',
      'Mampu menyingkirkan pemain ancaman utama seperti Doktor, Detektif atau Peramal.',
      'Kelihatan seperti penduduk biasa semasa perbincangan siang dan proses undian.',
    ],
    weaknesses: [
      'Serangan boleh digagalkan sepenuhnya jika Doktor menyelamatkan sasaran yang sama.',
      'Boleh ditewaskan serta-merta oleh tembakan tepat Detektif atau ramalan tepat Peramal.',
      'Terpaksa menanggung tekanan apabila bilangan pemain semakin mengecil.',
    ],
    howToPlay: [
      'Pada fasa malam, pilih sasaran yang paling berbahaya atau paling aktif menganalisis pemain lain.',
      'Semasa perbincangan siang, gunakan alasan yang munasabah tanpa terlalu mendesak tuduhan terhadap seorang pemain sahaja.',
      'Ikut rentak perbincangan kumpulan supaya nama anda tidak menonjol sebagai suspek utama.',
    ],
    strategies: [
      'Jangan selalu menyerang pemain yang baru sahaja berbalah dengan anda pada waktu siang.',
      'Perhatikan siapa yang paling bijak membaca pergerakan pemain lain — mereka mungkin Detektif atau Peramal.',
      'Sesekali lindungi atau bersetuju dengan tuduhan penduduk lain agar kelihatan sebagai ahli Pasukan Baik yang jujur.',
    ],
    winningConditions:
      'Menang bersama Pasukan Jahat apabila 2 pemain Evil masih hidup dan tepat 4 pemain kekal hidup, ATAU apabila 1 pemain Evil masih hidup dan tepat 3 pemain kekal hidup.',
    specialInteractions: [
      'Jika Doktor menyelamatkan sasaran anda pada malam yang sama, sasaran terselamat dan laporan pagi menyatakan sasaran berjaya diselamatkan.',
      'Jika anda menyerang Joker pada waktu malam, Joker akan tersingkir dan kalah — ini peluang selamat bagi Pembunuh.',
      'Jika ditembak oleh Detektif atau diramal tepat oleh Peramal, permainan tamat serta-merta dengan kemenangan Pasukan Baik.',
    ],
  },
  DOKTOR: {
    id: 'DOKTOR',
    roleName: 'Doktor',
    teamLabel: 'Pasukan Baik',
    teamTone: 'GOOD',
    characterStory:
      'Setiap kali malam bertukar hening, lentera minyak kecil menyala di jendela klinik batu lama. Doktor tahu nyawa seorang penduduk bergantung pada firasat dan keberaniannya untuk tiba tepat pada waktunya.',
    backgroundHistory:
      'Belajar ilmu herba dan pembedahan di kota pelabuhan selatan sebelum pulang ke kampung halaman. Selepas kejadian pembunuhan misteri mula berlaku, dia bersumpah tidak akan membiarkan satu lagi nyawa tidak berdosa terkorban selagi dia masih bernyawa.',
    residence: 'Klinik batu beratap merah berhampiran dataran utama kampung.',
    personality: 'Prihatin, berhati-hati, tabah menghadapi tekanan, serta gemar menilai bukti sebelum membuat keputusan.',
    specialAbilities:
      'Pada setiap malam (Langkah 2), Doktor memilih seorang pemain yang masih hidup untuk dilindungi. Jika pemain tersebut diserang Pembunuh pada malam yang sama, mangsa terselamat.',
    strengths: [
      'Satu-satunya peranan yang mampu membatalkan serangan malam Pembunuh secara langsung.',
      'Boleh menyelamatkan nyawa sendiri atau pemain penting seperti Detektif dan Peramal.',
      'Kehadiran Doktor memberi ruang masa lebih panjang kepada Pasukan Baik untuk menyiasat.',
    ],
    weaknesses: [
      'Tidak mengetahui siapa Pembunuh atau sasaran sebenar serangan pada malam tersebut.',
      'Jika anda tersingkir awal, Pasukan Baik kehilangan benteng pertahanan utama.',
      'Tersalah mendedahkan identiti terlalu awal akan menjadikan anda sasaran utama Pembunuh.',
    ],
    howToPlay: [
      'Pada malam pertama, pertimbangkan sama ada untuk melindungi diri sendiri atau pemain yang paling dipercayai.',
      'Catat corak perbincangan siang untuk meneka siapa yang berpotensi diserang oleh Pembunuh malam seterusnya.',
      'Elakkan mengumumkan diri sebagai Doktor kecuali keadaan benar-benar terdesak untuk mengelakkan undian salah.',
    ],
    strategies: [
      'Lindungi pemain yang kelihatan bijak berhujah kerana Pembunuh gemar menyingkirkan pemikir utama.',
      'Jangan mengulang pilihan yang sama setiap malam tanpa sebab kerana Pembunuh akan mengalihkan sasaran.',
      'Simpan maklumat siapa yang anda selamatkan sehingga detik genting supaya Pembunuh sukar membaca langkah anda.',
    ],
    winningConditions:
      'Menang bersama Pasukan Baik hanya apabila semua pemain Evil Team DAN Copier berjaya disingkirkan (Joker tidak perlu disingkirkan).',
    specialInteractions: [
      'Perlindungan hanya menghalang serangan Pembunuh pada waktu malam, bukan tembakan Detektif atau undian siang.',
      'Jika anda menyelamatkan mangsa serangan Pembunuh, mangsa kekal hidup dan anda tidak akan didedahkan dalam laporan pagi.',
      'Tiada kesan terhadap kuasa ramalan Peramal yang gagal.',
    ],
  },
  DETEKTIF: {
    id: 'DETEKTIF',
    roleName: 'Detektif',
    teamLabel: 'Pasukan Baik',
    teamTone: 'GOOD',
    characterStory:
      'Dengan kot labuh berwarna gelap dan sepucuk pistol perak bersarung kulit, Detektif ialah penghakim terakhir kampung ketika undang-undang biasa mula goyah. Setiap butir peluru membawa risiko besar antara keadilan atau malapetaka.',
    backgroundHistory:
      'Pernah mengetuai unit penyiasat jenayah diraja selama sepuluh tahun. Setelah kes misteri pembunuhan bersiri meragut rakan setugasnya, dia menjejaki punca kejadian sehingga ke Kampung Ravencrest dan mengambil alih siasatan secara bersendirian.',
    residence: 'Loteng atas balai arsip lama yang menghadap seluruh jalan utama kampung.',
    personality: 'Tegas, analitikal, tidak mudah terpedaya oleh emosi, dan berani mengambil risiko terukur.',
    specialAbilities:
      'Pada setiap malam (Langkah 3), Detektif boleh memilih seorang pemain untuk ditembak. Jika mengenai Pembunuh, Pasukan Baik terus menang. Selagi Detektif masih hidup, tiada undian dijalankan pada pagi tersebut.',
    strengths: [
      'Berkuasa menamatkan permainan serta-merta dengan menewaskan Pembunuh pada waktu malam.',
      'Menghalang undian siang yang kelam-kabut selagi masih bernyawa.',
      'Dapat bertindak tegas berdasarkan pemerhatian terhadap pemain mencurigakan.',
    ],
    weaknesses: [
      'Kesilapan menembak penduduk tidak bersalah merugikan Pasukan Baik dengan ketara.',
      'Jika tertembak Joker, Joker terus menang secara individu!',
      'Kematian Detektif akan membuka semula fasa undian pagi yang berisiko tinggi.',
    ],
    howToPlay: [
      'Perhatikan dengan teliti siapa yang bercakap bercanggah, cuba mengalih topik atau terlalu senyap.',
      'Jangan tergesa-gesa menembak pemain hanya kerana satu gurauan — nilaikan niat sebenar mereka.',
      'Simpan identiti anda secara rahsia agar Pembunuh tidak menjadikan anda sasaran utama malam.',
    ],
    strategies: [
      'Awasi pemain yang kelihatan terlalu terdesak mahu diundi keluar atau mencetuskan kemarahan — mereka mungkin Joker!',
      'Jika anda masih hidup, gunakan ruang waktu tanpa undian untuk mengumpul lebih banyak maklumat daripada perbualan.',
      'Apabila yakin terhadap seseorang yang berkelakuan pelik dan mengelak soalan secara konsisten, bertindaklah dengan tepat.',
    ],
    winningConditions:
      'Menang bersama Pasukan Baik hanya apabila semua pemain Evil Team DAN Copier berjaya disingkirkan (Joker tidak perlu disingkirkan).',
    specialInteractions: [
      'Tembakan Detektif menembusi perlindungan Doktor.',
      'Jika anda menembak Joker, Joker menang secara serta-merta dan permainan berakhir.',
      'Selagi Detektif hidup, fasa undian pagi dibatalkan secara automatik mengikut peraturan asas kampung.',
    ],
  },
  PERAMAL: {
    id: 'PERAMAL',
    roleName: 'Peramal',
    teamLabel: 'Pasukan Baik',
    teamTone: 'GOOD',
    characterStory:
      'Duduk bersila di hadapan bara api yang bertukar ungu kebiruan, Peramal mampu mendengar bisikan masa hadapan. Namun setiap penglihatan menuntut bayaran: satu kesilapan ramalan boleh meragut nyawanya sendiri.',
    backgroundHistory:
      'Dilahirkan ketika gerhana bulan penuh, Peramal mewarisi kitab nujum kuno daripada neneknya. Penduduk kampung jarang mempercayai ramalannya sehinggalah tragedi pertama benar-benar terjadi seperti yang telah ditulis di dinding kuil lama.',
    residence: 'Menara kayu kecil di lereng bukit barat yang dikelilingi loceng angin.',
    personality: 'Pendiam, tajam pemerhatian, tenang ketika orang lain panik, dan sangat berhati-hati memilih kata.',
    specialAbilities:
      'Setiap malam (Langkah 4), Host bertanya sama ada Peramal mahu membuat ramalan. Jika memilih untuk meramal dan tepat meneka Pembunuh, Pasukan Baik terus menang. Jika ramalan salah, Peramal sendiri akan tersingkir.',
    strengths: [
      'Berpeluang memenangi permainan dalam satu langkah tepat tanpa perlu melalui undian panjang.',
      'Boleh memilih untuk melangkau ramalan jika belum cukup yakin dengan bukti.',
      'Memberikan tekanan psikologi yang besar kepada Pembunuh sepanjang perlawanan.',
    ],
    weaknesses: [
      'Ramalan yang salah menyebabkan penyingkiran serta-merta ke atas diri sendiri.',
      'Tidak dapat berkongsi bukti pasti sebelum membuat keputusan.',
      'Mudah menjadi sasaran Pembunuh jika terlalu banyak membuat analisis tajam pada siang hari.',
    ],
    howToPlay: [
      'Gunakan pusingan awal untuk mendengar perbualan dan mengumpul petunjuk dengan memilih Langkau jika perlu.',
      'Buat ramalan hanya apabila anda mempunyai keyakinan tinggi atau apabila bilangan pemain sudah semakin kritikal.',
      'Elakkan membuat dakwaan terlalu terbuka jika tidak bersedia menerima risiko diburu pada waktu malam.',
    ],
    strategies: [
      'Perhatikan pemain yang sering mengubah alasan atau menuduh tanpa bukti jelas.',
      'Jangan takut untuk melangkau giliran malam pertama; kesabaran adalah senjata utama Peramal.',
      'Apabila tinggal sedikit pemain, kebarangkalian ramalan tepat meningkat mendadak — gunakan kelebihan ini.',
    ],
    winningConditions:
      'Menang bersama Pasukan Baik hanya apabila semua pemain Evil Team DAN Copier berjaya disingkirkan (Joker tidak perlu disingkirkan).',
    specialInteractions: [
      'Ramalan tepat menamatkan permainan serta-merta tanpa mengira perlindungan Doktor.',
      'Ramalan yang tersilap (sama ada mengenai Penduduk, Doktor, Detektif atau Joker) menyebabkan Peramal tersingkir serta-merta.',
      'Boleh melangkau giliran pada bila-bila masa tanpa menerima sebarang penalti.',
    ],
  },
  VILLAGER: {
    id: 'VILLAGER',
    roleName: 'Penduduk (Villager)',
    teamLabel: 'Pasukan Baik',
    teamTone: 'GOOD',
    characterStory:
      'Tanpa senjata perak atau kitab nujum, Penduduk kampung tetap menjadi nadi utama perjuangan. Ketajaman akal, keberanian bersuara dan kesepaduan undian mereka mampu menumbangkan ancaman paling gelap sekali pun.',
    backgroundHistory:
      'Terdiri daripada petani, tukang besi, pedagang dan penulis di Ravencrest. Mereka saling mengenali bertahun-tahun, namun ketakutan malam kini memaksa setiap penduduk menilai semula siapa kawan dan siapa lawan.',
    residence: 'Rumah kayu dan batu di sekitar dataran pasar Kampung Ravencrest.',
    personality: 'Jujur, bersatu padu, kadang-kadang mudah cemas tetapi sanggup berjuang demi keselamatan bersama.',
    specialAbilities:
      'Tiada kuasa khas pada waktu malam. Kekuatan utama Penduduk terletak pada pemerhatian tajam semasa siang dan kuasa undian apabila fasa undian diaktifkan.',
    strengths: [
      'Tidak berisiko melakukan kesilapan kuasa malam yang membunuh diri sendiri.',
      'Bebas bertanya soalan dan mencungkil percanggahan daripada pemain lain tanpa takut mendedahkan peranan penting.',
      'Memegang peranan besar dalam menentukan keputusan undian siang apabila Detektif telah tiada.',
    ],
    weaknesses: [
      'Tidak mampu melindungi diri sendiri daripada serangan malam Pembunuh.',
      'Tiada maklumat rahsia pada permulaan permainan.',
      'Mudah dikelirukan oleh tipu helah Pembunuh atau lakonan Joker.',
    ],
    howToPlay: [
      'Ikut serta secara aktif dalam perbincangan siang dan catat setiap percanggahan kata pemain lain.',
      'Fikir sebelum mengundi — pastikan pemain yang anda undi bukan Joker yang sengaja memancing kemarahan.',
      'Bantu melindungi pemain yang mungkin berperanan penting dengan tidak memaksa mereka mendedahkan identiti terlalu awal.',
    ],
    strategies: [
      'Ajukan soalan mudah tetapi khusus kepada pemain yang terlalu senyap atau menuduh tanpa alasan.',
      'Bandingkan siapa yang selalu menyokong siapa semasa fasa perbincangan dan undian.',
      'Jika situasi kelihatan tidak pasti, pertimbangkan untuk melangkau undian daripada tersilap menyingkirkan ahli pasukan sendiri.',
    ],
    winningConditions:
      'Menang bersama Pasukan Baik hanya apabila semua pemain Evil Team DAN Copier berjaya disingkirkan (Joker tidak perlu disingkirkan).',
    specialInteractions: [
      'Tidak mempunyai giliran malam.',
      'Mungkin terselamat daripada serangan Pembunuh jika kebetulan dilindungi oleh Doktor.',
      'Tiada kesan khas jika disiasat atau ditembak — selain kerugian bilangan ahli Pasukan Baik.',
    ],
  },
  JOKER: {
    id: 'JOKER',
    roleName: 'Joker',
    teamLabel: 'Pasukan Neutral',
    teamTone: 'NEUTRAL',
    characterStory:
      'Di tengah tangisan dan ketakutan kampung, kedengaran satu tawa halus dari lorong tepi pasar. Joker tidak peduli siapa yang hidup atau mati — baginya, seluruh kampung hanyalah pentas untuk satu persembahan tipu daya yang sempurna.',
    backgroundHistory:
      'Bekas penghibur kelana yang diusir daripada kota raya kerana gurauan berbahaya yang hampir merobohkan istana bangsawan. Dia tiba di Ravencrest tepat ketika kekacauan bermula dan menjadikan kecurigaan penduduk sebagai mainannya.',
    residence: 'Kereta kuda usang yang berpindah-randah di pinggir padang timur kampung.',
    personality: 'Nakal, dramatik, tidak dapat diramal, gemar mencetuskan kekeliruan dan ketawa dalam bahaya.',
    specialAbilities:
      'Bukan ahli Pasukan Baik atau Pasukan Jahat. Joker menang secara bersendirian apabila dia berjaya membuat Detektif menembaknya pada waktu malam atau membuat majoriti pemain mengundinya keluar pada waktu siang.',
    strengths: [
      'Memiliki syarat kemenangan unik yang tidak bergantung pada kekalahan Pembunuh.',
      'Bebas berlakon mencurigakan tanpa perlu mempertahankan ahli pasukan lain.',
      'Menyebabkan kedua-dua pasukan terpaksa berhati-hati sebelum menuduh atau menembak.',
    ],
    weaknesses: [
      'Akan kalah serta-merta jika dibunuh oleh Pembunuh pada waktu malam.',
      'Jika lakonan terlalu ketara sebagai Joker, penduduk dan Detektif akan sengaja mengabaikan anda.',
      'Tiada rakan sepasukan untuk membantu dalam perbincangan.',
    ],
    howToPlay: [
      'Tunjukkan kelakuan sedikit mencurigakan seperti menukar alasan kecil, tetapi jangan terlalu melampau sehingga jelas anda ialah Joker.',
      'Elakkan membuat Pembunuh menyangka anda ialah Doktor, Detektif atau Peramal — kerana mereka mungkin membunuh anda pada waktu malam!',
      'Apabila fasa undian bermula, pancing keraguan penduduk dengan hujah yang sengaja rapuh.',
    ],
    strategies: [
      'Berpura-pura menjadi Pembunuh yang gugup mempertahankan diri adalah cara terbaik memancing undian siang.',
      'Sesekali balas tuduhan seseorang dengan jawapan kabur agar Detektif merasa terdorong untuk menembak anda.',
      'Baca rentak kumpulan: jika pemain lain terlalu berhati-hati, tarik perhatian secara perlahan-lahan dan bukannya menjerit mahu diundi.',
    ],
    winningConditions:
      'Menang secara individu (Pasukan Neutral) jika berjaya ditembak oleh Detektif pada waktu malam ATAU mendapat undian tertinggi semasa fasa undian siang. Kalah jika dibunuh Pembunuh.',
    specialInteractions: [
      'Jika ditembak oleh Detektif, permainan tamat serta-merta dengan kemenangan Joker.',
      'Jika disingkirkan melalui undian siang, permainan tamat serta-merta dengan kemenangan Joker.',
      'Jika diserang dan dibunuh oleh Pembunuh pada waktu malam, Joker tersingkir dan kalah.',
    ],
  },
};

export interface AdvancedRoleLoreEntry {
  id: import('./types.ts').AdvancedRoleId;
  roleName: string;
  teamLabel: string;
  teamTone: 'GOOD' | 'EVIL' | 'NEUTRAL';
  characterStory: string;
  backgroundHistory: string;
  residence: string;
  personality: string;
  specialAbilities: string;
  strengths: string[];
  weaknesses: string[];
  howToPlay: string[];
  strategies: string[];
  winningConditions: string;
  specialInteractions: string[];
  restrictions: string[];
}

export const ADVANCED_ROLE_LORE_ENTRIES: Record<
  import('./types.ts').AdvancedRoleId,
  AdvancedRoleLoreEntry
> = {
  GUARDIAN: {
    id: 'GUARDIAN',
    roleName: 'Guardian',
    teamLabel: 'Pasukan Baik (Good Team)',
    teamTone: 'GOOD',
    characterStory:
      'Berdiri teguh di bawah bayangan menara kota lama, Guardian mengangkat perisai rune purba yang mampu menangkis serangan fizikal mahupun sumpahan malam. Setiap langkah perlindungannya menjadi benteng terakhir buat penduduk Ravencrest.',
    backgroundHistory:
      'Pewaris terakhir kesatria penjaga sempadan yang bersumpah melindungi kampung ketika ancaman malam kembali menjelma.',
    residence: 'Kubu batu tua di laluan masuk selatan Kampung Ravencrest.',
    personality: 'Setia, tabah, berdisiplin tinggi dan sentiasa mengutamakan nyawa orang lain.',
    specialAbilities:
      'Bertindak pada Langkah 2 (sebelum Pembunuh). Melindungi seorang pemain hidup lain sehingga tamat malam itu. Perlindungan menghalang serangan Pembunuh, tembakan Detektif dan kesan ramalan Peramal.',
    strengths: [
      'Menghalang tiga ancaman malam sekali gus: Pembunuh, Detektif dan Peramal.',
      'Melindungi pemain penting daripada tembakan tersilap Detektif atau ramalan gagal.',
      'Memberi masa bernilai kepada Pasukan Baik untuk mengumpul maklumat.',
    ],
    weaknesses: [
      'Tidak boleh melindungi diri sendiri.',
      'Wajib menukar sasaran berbeza setiap malam.',
      'Perlindungan terputus serta-merta jika Guardian mati atau jika Devil memilih sasaran yang sama.',
    ],
    howToPlay: [
      'Pada setiap malam, pilih pemain hidup yang paling berpotensi diserang.',
      'Jangan ulang sasaran malam sebelumnya.',
      'Pantau pergerakan pagi untuk meneka siapa yang mungkin menjadi sasaran Devil.',
    ],
    strategies: [
      'Elakkan melindungi pemain yang terlalu menonjol sebagai sasaran Shadow Bond Devil.',
      'Lindungi pemain yang dipercayai supaya mereka terselamat daripada tembakan tersilap Detektif.',
    ],
    winningConditions:
      'Menang bersama Good Team hanya apabila semua pemain Evil Team DAN Copier berjaya disingkirkan (Joker tidak perlu disingkirkan).',
    specialInteractions: [
      'Jika Devil memilih pemain yang sama malam itu, Shadow Bond mematahkan perlindungan Guardian.',
      'Jika Guardian mati pada waktu malam, perlindungan lenyap serta-merta tetapi pemain dilindungi tidak mati secara automatik.',
      'Menghalang kesan ramalan Peramal sama ada betul ATAU salah (kedua-dua Peramal & sasaran terselamat).',
    ],
    restrictions: [
      'Tidak boleh melindungi diri sendiri.',
      'Mesti memilih pemain lain pada malam berikutnya.',
    ],
  },
  DEVIL: {
    id: 'DEVIL',
    roleName: 'Devil',
    teamLabel: 'Pasukan Jahat (Evil Team)',
    teamTone: 'EVIL',
    characterStory:
      'Dari rekahan bara dan asap obsidian, Devil muncul membawa rantai bayangan yang tidak kelihatan oleh mata kasar. Sesiapa yang terikat oleh sumpah gelapnya berkongsi takdir kematian bersamanya.',
    backgroundHistory:
      'Entiti purba yang terikat di bawah kuil runtuh dan bangkit kembali apabila pertumpahan darah malam memanggil namanya.',
    residence: 'Ruang bawah tanah runtuh berhampiran gereja lama di hujung kampung.',
    personality: 'Tenang, manipulatif, penuh helah dan gemar menjadikan perisai musuh sebagai alat perangkap.',
    specialAbilities:
      'Bertindak pada Langkah 3 (selepas Guardian, sebelum Pembunuh). Memilih seorang pemain hidup sebagai sasaran Shadow Bond. Boleh menukar sasaran pada malam lain.',
    strengths: [
      'Mampu mematahkan perlindungan Guardian jika memilih sasaran yang sama.',
      'Jika Devil mati, mangsa Shadow Bond turut mati bersama Devil.',
      'Mencipta tekanan psikologi yang besar terhadap Detektif dan Judge.',
    ],
    weaknesses: [
      'Jika mangsa Shadow Bond membunuh Devil secara langsung (contoh: Detektif menembak Devil), mangsa terselamat!',
      'Pembunuh masih boleh tersilap menyerang Devil kerana tidak mengetahui identiti rakan sepasukan.',
    ],
    howToPlay: [
      'Pilih pemain penting yang berpotensi dilindungi Guardian untuk memutuskan perisainya.',
      'Tukar sasaran Shadow Bond apabila suspek utama kampung mula berubah.',
    ],
    strategies: [
      'Ikat pemain yang anda syaki ialah Doktor atau Peramal supaya mereka turut tumbang jika anda disingkirkan.',
      'Hati-hati memilih pemain yang berisiko menjadi Detektif supaya pengecualian pembunuh langsung tidak menyelamatkan mereka.',
    ],
    winningConditions:
      'Menang bersama Evil Team apabila 2 pemain Evil masih hidup dan tepat 4 pemain kekal hidup, ATAU apabila 1 pemain Evil masih hidup dan tepat 3 pemain kekal hidup.',
    specialInteractions: [
      'Jika sasaran sama dengan Guardian, pemain menjadi sasaran Shadow Bond dan perlindungan Guardian terbatal.',
      'Jika sasaran mati, Devil kekal hidup.',
      'Jika Devil mati dibunuh terus oleh mangsa Shadow Bond, mangsa tersebut TERSELAMAT daripada kesan Shadow Bond.',
    ],
    restrictions: [
      'Tidak boleh memilih diri sendiri atau pemain yang sudah mati.',
    ],
  },
  COPIER: {
    id: 'COPIER',
    roleName: 'Copier',
    teamLabel: 'Pasukan Neutral (Neutral Team)',
    teamTone: 'NEUTRAL',
    characterStory:
      'Di balik topeng porselin retak dan cermin perak purba, Copier memerhati tanpa wajah sendiri. Dia menambat takdirnya pada seorang penduduk — hidup mati dan kemenangan yang bakal dicuri semuanya terpantul dalam cermin itu.',
    backgroundHistory:
      'Pengembara misteri tanpa nama yang hanya wujud melalui bayangan identiti orang lain.',
    residence: 'Bilik cermin berdebu di tingkat atas rumah penginapan lama.',
    personality: 'Pendiam, pemerhati tajam dan sentiasa berpihak kepada bayangannya sendiri.',
    specialAbilities:
      'Bertindak pada Langkah 8 (Malam 1 sahaja). Memilih seorang pemain secara kekal sebagai sasaran salinan. Copier berkongsi kematian sasaran serta merampas kemenangan pasukan sasaran secara individu!',
    strengths: [
      'Boleh merampas kemenangan pasukan lain secara solo.',
      'Tidak perlu mendedahkan diri semasa fasa malam seterusnya.',
    ],
    weaknesses: [
      'Jika sasaran yang disalin mati, Copier turut mati serta-merta.',
      'Pilihan malam pertama adalah kekal dan tidak boleh ditukar.',
      'Sah sebagai sasaran hukuman mati oleh The Judge.',
    ],
    howToPlay: [
      'Pada malam pertama, pilih seorang pemain yang anda rasa paling sukar dibunuh dan paling berpeluang menang.',
      'Selepas itu, bantu lindungi sasaran anda melalui undian tanpa mendedahkan kaitan anda.',
    ],
    strategies: [
      'Perhatikan corak permainan dan pastikan sasaran anda tidak diundi keluar oleh kampung.',
      'Jangan terlalu agresif mempertahankan sasaran supaya tidak mengundang syak The Judge.',
    ],
    winningConditions:
      'Copier mengikut keputusan menang atau kalah pemain yang dipilih pada malam pertama.',
    specialInteractions: [
      'Jika sasaran mati atas apa jua sebab, Copier turut mati serta-merta.',
      'Good Team tidak boleh menang selagi Copier masih hidup.',
      'Copier ialah Neutral (bukan Evil) tetapi dikira dalam jumlah pemain hidup bagi had kemenangan Evil Team.',
    ],
    restrictions: [
      'Hanya boleh memilih sekali pada malam pertama.',
      'Tidak boleh menukar sasaran atau memilih diri sendiri.',
    ],
  },
  THIEF: {
    id: 'THIEF',
    roleName: 'The Thief',
    teamLabel: 'Sementara (Temporary)',
    teamTone: 'NEUTRAL',
    characterStory:
      'Melangkah di atas bumbung basah kampung ketika bulan sabit tenggelam di balik awan, The Thief tidak mencari emas — dia mencuri identiti dan kuasa pemain lain sebelum sesiapa pun menyedarinya.',
    backgroundHistory:
      'Bekas dalang penyamaran kota besar yang terkenal mampu menukar wajah dan peranan dalam satu kelipan mata.',
    residence: 'Tiada tempat tetap; sering berpindah di lorong sempit sekitar bumbung pasar.',
    personality: 'Pantas, licik, mudah menyesuaikan diri dan penuh teka-teki.',
    specialAbilities:
      'Bertindak paling awal pada Langkah 1 (Malam 1 sahaja). Memilih seorang pemain untuk mencuri peranannya. Pemilik asal menjadi Villager. Jika memilih Villager, mereka bertukar identiti dan Villager asal kini mengambil giliran mencuri!',
    strengths: [
      'Mampu merampas peranan penting seperti Detektif, Pembunuh, Guardian atau Peramal.',
      'Mengubah strategi permainan serta-merta pada malam pertama.',
      'Terus menggunakan kebolehan peranan baharu mengikut jadual rasmi.',
    ],
    weaknesses: [
      'Hanya boleh mencuri sekali sahaja.',
      'Jika tersalah memilih Villager, anda sendiri menjadi Villager biasa!',
    ],
    howToPlay: [
      'Pada malam pertama, pilih seorang pemain untuk mengambil alih peranannya.',
      'Selepas bertukar peranan, mainlah sepenuhnya mengikut pasukan dan syarat kemenangan peranan baharu tersebut.',
    ],
    strategies: [
      'Semak paparan Peranan Saya selepas giliran pertama supaya anda tahu identiti sebenar baharu anda.',
    ],
    winningConditions:
      'Mengikuti syarat kemenangan peranan dan pasukan yang berjaya dicuri.',
    specialInteractions: [
      'Jika memilih peranan khas: Thief menjadi peranan itu, pemilik asal menjadi Villager.',
      'Jika memilih Villager: Thief menjadi Villager, Villager asal menjadi Thief dan mengambil giliran mencuri.',
      'Tiada peranan unik yang akan digandakan.',
    ],
    restrictions: [
      'Hanya bertindak pada malam pertama sahaja.',
      'Tidak boleh mencuri lebih daripada sekali.',
    ],
  },
  JUDGE: {
    id: 'JUDGE',
    roleName: 'The Judge',
    teamLabel: 'Pasukan Baik (Good Team)',
    teamTone: 'GOOD',
    characterStory:
      'Duduk di kerusi kayu mahkamah kampung di bawah cahaya lilin malap, The Judge menunggu saat undang-undang biasa gagal. Apabila Detektif rebah, tukul kehakimannya menjadi penentu mutlak hidup dan mati.',
    backgroundHistory:
      'Bekas hakim agung yang memilih bersara di Ravencrest namun terpaksa mengangkat kembali neraca keadilan apabila kegelapan melanda.',
    residence: 'Dewan penghakiman batu di sebelah utara dataran kampung.',
    personality: 'Tegas, berwibawa, sukar dibaca dan mementingkan keadilan muktamad.',
    specialAbilities:
      'Tiada tindakan malam. Aktif dalam fasa undian HANYA selepas Detektif mati. Boleh memilih untuk menghakimi seorang pemain (Evil atau Copier tersingkir serta-merta) ATAU menolak untuk undian biasa. Juga pemutus seri undian tanpa risiko mati.',
    strengths: [
      'Boleh menyingkirkan Evil atau Copier walaupun tanpa undian terbanyak.',
      'Memecahkan seri undian tanpa risiko kematian sendiri.',
      'Mengawal arah fasa undian apabila Detektif telah tiada.',
    ],
    weaknesses: [
      'Tidak aktif selagi Detektif masih hidup.',
      'Salah menjatuhkan hukuman ke atas pemain tidak sah (Good) menyebabkan Judge sendiri mati!',
      'Memilih Joker memberikan kemenangan individu serta-merta kepada Joker.',
    ],
    howToPlay: [
      'Apabila Detektif mati, pilih antara menggunakan Kuasa Penghakiman Khas atau menolak ke undian biasa.',
      'Gunakan kuasa khas hanya apabila benar-benar yakin sasaran ialah Evil atau Copier.',
    ],
    strategies: [
      'Awasi pemain yang kelihatan mahu mengundang hukuman kerana mereka mungkin Joker.',
      'Jika ragu-ragu, pilih Tolak supaya undian biasa berjalan dan simpan nyawa anda untuk pusingan seterusnya.',
    ],
    winningConditions:
      'Menang bersama Good Team hanya apabila semua pemain Evil Team DAN Copier berjaya disingkirkan (Joker tidak perlu disingkirkan).',
    specialInteractions: [
      'Sasaran sah penghakiman: pemain Evil (Pembunuh, Devil, Envious dalam keadaan Evil) atau Copier.',
      'Menghakimi Joker menamatkan permainan serta-merta dengan kemenangan Joker.',
      'Keputusan memecah seri undian tidak membunuh Judge.',
    ],
    restrictions: [
      'Tidak boleh aktif semasa Detektif hidup.',
      'Hanya satu penghakiman khas bagi setiap fasa undian.',
      'Jika menolak penghakiman khas, Judge tidak mengundi dalam undian biasa pusingan itu.',
    ],
  },
  ENVIOUS: {
    id: 'ENVIOUS',
    roleName: 'The Envious',
    teamLabel: 'Pasukan Berubah (Shifting Team)',
    teamTone: 'NEUTRAL',
    characterStory:
      'Menyimpan loket hati retak yang berdenyut antara hijau cemburu dan emas kasih sayang, The Envious hidup di perbatasan dua emosi. Kesetiaan terakhirnya hanya ditentukan oleh siapa yang masih hidup di hatinya apabila malam terakhir berakhir.',
    backgroundHistory:
      'Penduduk terasing yang hati dan kesetiaannya sentiasa bergolak antara rasa dengki dan dambaan kasih.',
    residence: 'Pondok taman terbiar di balik dinding batu timur kampung.',
    personality: 'Emosional, misteri, tidak menentu tetapi amat setia kepada orang yang disayanginya.',
    specialAbilities:
      'Bermula dalam Keadaan Iri (Evil Team). Selepas menghabiskan 3 malam dalam keadaan ini, boleh memilih seorang pemain hidup untuk menjadi orang disayangi dan bertukar ke Keadaan Cinta (Good Team). Jika orang disayangi mati, kembali ke Keadaan Iri (Evil Team).',
    strengths: [
      'Boleh menukar kesetiaan pasukan mengikut keadaan permainan.',
      'Fleksibel sama ada menyokong Evil Team atau Good Team.',
    ],
    weaknesses: [
      'Perlu menunggu 3 malam penuh setiap kali berada dalam Keadaan Iri.',
      'Kematian orang disayangi menyebabkan Envious terhumban semula ke Evil Team.',
    ],
    howToPlay: [
      'Pada 3 malam pertama dalam Keadaan Iri, bantu Evil Team kekal hidup atau sembunyikan identiti anda.',
      'Selepas 3 malam, pilih seorang pemain hidup yang berpeluang bertahan lama sebagai orang disayangi.',
    ],
    strategies: [
      'Jangan pilih pemain yang kelihatan hampir mati kerana jika mereka gugur, anda kembali ke Keadaan Iri dan mula mengira 3 malam semula.',
    ],
    winningConditions:
      'Keadaan akhir (Evil dalam Keadaan Iri / Good dalam Keadaan Cinta) menentukan kemenangan anda.',
    specialInteractions: [
      'Jika orang disayangi mati atas apa jua sebab (serangan, tembakan, ramalan, undian, Shadow Bond, dsb.), Envious serta-merta kembali ke Evil Team.',
      'Hanya boleh menyayangi seorang pemain hidup pada satu masa.',
    ],
    restrictions: [
      'Tidak boleh memilih pemain yang sudah mati atau diri sendiri.',
      'Mesti melengkapkan 3 malam dalam Keadaan Iri sebelum memilih orang disayangi.',
    ],
  },
};

export function getRoleLoreEntry(
  roleId: import('./types.ts').AnyRoleId,
): RoleLoreEntry | AdvancedRoleLoreEntry {
  if (roleId in ADVANCED_ROLE_LORE_ENTRIES) {
    return ADVANCED_ROLE_LORE_ENTRIES[roleId as import('./types.ts').AdvancedRoleId];
  }
  return ROLE_LORE_ENTRIES[roleId as RoleId];
}

