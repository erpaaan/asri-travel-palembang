'use client';

export default function PaymentModal({
  proofUrl,
  bookingCode,
}: {
  proofUrl?: string | null;
  bookingCode: string;
}) {
  if (!proofUrl) return null;

  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-xs font-bold text-[#ef5a2f]">Lihat bukti {bookingCode}</summary>
      <a href={proofUrl} target="_blank" rel="noreferrer" className="mt-2 block text-xs font-semibold underline">Buka bukti pembayaran</a>
    </details>
  );
}
