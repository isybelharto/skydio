export const assetGroups = [
  {
    id: 'visual',
    title: 'Aset Visual Utama',
    phase: 'Pre-Production & Lookdev',
    description: 'Gunakan reference image, LoRA, atau Character Reference untuk menjaga tampilan film tetap konsisten antaradegan.',
    types: [
      ['character', 'Character Sheet (Turnaround Sheet)', 'Gambar karakter dari depan, samping, dan belakang dengan latar polos. Sertakan variasi ekspresi untuk menjaga konsistensi wajah, rambut, dan postur.'],
      ['wardrobe', 'Wardrobe / Costume Sheet', 'Kumpulkan variasi pakaian untuk tiap adegan, misalnya pakaian kasual, formal, atau kostum kotor dan robek setelah adegan aksi.'],
      ['environment', 'Environment / Location Concept', 'Siapkan gambar lokasi dengan sudut lebar untuk establishing shot. Buat variasi pagi, sore, malam, atau hujan untuk menjaga suasana antaradegan.'],
      ['props', 'Prop & Vehicle Sheet', 'Dokumentasikan bentuk dan detail properti atau kendaraan yang berulang dalam film agar tampilannya konsisten saat dibuat ulang.'],
      ['style', 'Style Reference / Moodboard', 'Tentukan gaya visual, palet warna, tekstur, karakter lensa, dan pencahayaan. Contohnya sinematik 35 mm, anime 90-an, atau claymation.'],
      ['interface', 'UI / Application Interface', 'Master layar dan status antarmuka aplikasi, navigasi, serta dashboard kendaraan.']
    ]
  },
  {
    id: 'scene',
    title: 'Aset Perencanaan Adegan',
    phase: 'Directing & Blocking',
    description: 'Siapkan panduan komposisi, posisi aktor, dan gerak kamera sebelum mengubah gambar menjadi video.',
    types: [
      ['storyboard', 'Storyboard / Keyframe Images', 'Siapkan gambar diam beresolusi tinggi untuk tiap shot. Character Sheet dan Environment dapat digabungkan dengan image prompting atau inpainting untuk membuat keyframe.'],
      ['depth-pose', 'Depth Maps / Pose Skeletons (OpenPose)', 'Gunakan peta kedalaman atau kerangka pose untuk mengarahkan gestur karakter dan tata letak objek, misalnya dalam alur ComfyUI dengan ControlNet.']
    ]
  },
  {
    id: 'audio',
    title: 'Aset Audio',
    phase: 'Sound Design & Voice',
    description: 'Lengkapi visual dengan dialog, efek suara, serta musik yang mendukung suasana cerita.',
    types: [
      ['dialogue', 'Voice Over & Dialogue', 'Simpan rekaman pengisi suara atau hasil AI Voice dengan intonasi dan emosi yang sesuai dengan adegan.'],
      ['sfx', 'Sound Effects (SFX)', 'Kumpulkan ambience seperti angin atau keramaian kota, foley seperti langkah kaki, serta efek suara untuk adegan aksi.'],
      ['music', 'Original Score / BGM', 'Pilih musik latar yang mengikuti ritme dan perubahan emosi di tiap babak.']
    ]
  },
  {
    id: 'post',
    title: 'Aset Pasca-Produksi',
    phase: 'Post-Production & Finishing',
    description: 'Siapkan klip untuk penyuntingan akhir, mulai dari peningkatan resolusi hingga penyelarasan dialog, warna, dan grafis.',
    types: [
      ['upscaled', 'Upscaled Footage', 'Simpan klip yang telah ditingkatkan ke 2K atau 4K. Periksa apakah detail wajah dan tekstur terlihat jelas serta bebas dari blur atau artefak yang mengganggu.'],
      ['lip-sync', 'Lip-Sync Layers', 'Simpan klip wajah karakter yang gerakan bibirnya sudah diselaraskan dengan trek dialog.'],
      ['color', 'LUTs & Film Grain', 'Simpan profil warna (Look-Up Tables) dan tekstur grain untuk menyatukan warna dan tampilan antar klip.'],
      ['titles', 'Title Cards & Credits', 'Simpan grafis 2D atau 3D untuk judul film, takarir, dan kredit akhir.']
    ]
  }
];

