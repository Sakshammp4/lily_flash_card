"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";

interface Props {
  onOpen: () => void;
}

export default function UploadParamWatcher({ onOpen }: Props) {
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get("upload") === "1") {
      onOpen();
      const url = new URL(window.location.href);
      url.searchParams.delete("upload");
      window.history.replaceState(null, "", url.toString());
    }
  }, [searchParams, onOpen]);

  return null;
}
