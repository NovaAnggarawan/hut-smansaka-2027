# Security Specification — Sistem Informasi Lomba HUT SMAN 1 Tejakula ke-40

## 1. Data Invariants
1. **Master Role Integrity**: Hanya `novaanggarawan78@gmail.com` (`email_verified == true`) atau dokumen `users/{uid}` dengan `role == 'super_admin'` yang dapat mengubah peran pengguna lain, mengunci/membuka kunci nilai final, mereset data, atau menghapus data juri/peserta.
2. **No Self-Assigned Privilege**: Pengguna baru yang membuat dokumen `users/{uid}` sendiri WAJIB memiliki `role == 'publik'` (kecuali email terverifikasi adalah admin bootstrap).
3. **Judge Scope Isolation**: Juri hanya boleh menulis dokumen `scores` untuk `competitionId` yang sama dengan `users/{uid}.assignedCompetitionId` dan tidak boleh mengubah nilai yang sudah berstatus `isLocked == true` (kecuali Super Admin).
4. **No Duplicate Scores**: ID dokumen `scores` bersifat deterministik (`{competitionId}_{participantId}_{judgeId}`) dan setiap penulisan harus menyertakan `updatedByUid == request.auth.uid`.
5. **Operator Boundary**: Operator hanya dapat mengubah `matchResults`, `players` (statistik gol/kartu), `liveScoreEvents`, dan skor/riwayat `cerdas_cermat` pada `participants`; tidak dapat mengubah `settings`, `users`, `judgingCriteria`, atau `winners`.
6. **PII Isolation**: Alamat email hanya tersimpan pada `users` dan `judges` yang tidak dapat dibaca oleh pengunjung publik maupun pengguna non-pemilik. Direktori juri publik (`judgePublicProfiles`) tidak mengandung email maupun kredensial.
7. **Immutable Audit Trail**: `activityLogs` hanya mengizinkan `create` oleh pengguna terverifikasi (admin/juri/operator) dengan `actorUid == request.auth.uid`; `update` dan `delete` selalu ditolak.
8. **Temporal & Volumetric Bounds**: Semua string divalidasi panjang maksimumnya, ID jalur divalidasi dengan `^[a-zA-Z0-9_\-]+$` (maks 128 karakter), `createdAt` dan `updatedAt` harus sama dengan `request.time`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Privilege Escalation (create)**: User non-admin mengirim `users/u1` dengan `{ "role": "super_admin", "email": "attacker@gmail.com" }`.
2. **Email Spoofing**: Token dengan `email: "novaanggarawan78@gmail.com"` tetapi `email_verified: false` mencoba menulis `settings/main`.
3. **Shadow Field Injection**: Juri mengirim field tambahan `{ "isAdmin": true }` pada dokumen `scores/s1`.
4. **Cross-Competition Judge Write**: Juri cabang `lbb` mencoba menulis `scores` dengan `competitionId: "senam"`.
5. **Locked Score Tampering**: Juri mencoba mengubah dokumen `scores` yang sudah memiliki `isLocked: true`.
6. **ID Poisoning**: Penyerang mencoba membuat dokumen `teams/{1500_char_id}` dengan ID melebihi 128 karakter atau mengandung karakter ilegal.
7. **PII Scraping**: Pengunjung tanpa login melakukan `list` atau `get` pada `/users` atau `/judges`.
8. **Audit Log Erasure**: Admin atau Operator mencoba melakukan `delete` atau `update` pada `/activityLogs/log1`.
9. **Spoofed Actor UID**: Operator membuat `liveScoreEvents` dengan `createdByUid: "other_user_uid"`.
10. **Fake Timestamp**: Pengguna mengirim `createdAt` masa depan/lampau alih-alih `request.time`.
11. **Value Poisoning**: Operator mencoba menulis `scoreA: "9999999"` (string) atau `scoreA: -5` pada `matchResults/M01`.
12. **Operator Settings Overwrite**: Operator mencoba mengubah `/settings/main` atau `/judgingCriteria/c1`.
