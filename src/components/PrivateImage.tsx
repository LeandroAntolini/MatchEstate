import type { ImgHTMLAttributes } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '../integrations/supabase/client';
import { useAuth } from './AuthProvider';
import { isPropertyPhotoPath } from '../lib/property-media';

export function PrivateImage({ src, alt = '', ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const { user } = useAuth();
  const privatePath = typeof src === 'string' && isPropertyPhotoPath(src);
  const { data } = useQuery({
    queryKey: ['property_photo', user?.id, src],
    enabled: !!user && privatePath,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from('property-media').createSignedUrl(src, 60);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 30_000, gcTime: 30_000, refetchInterval: 45_000, retry: 1,
  });
  return <img {...props} alt={alt} src={privatePath ? (data ?? '/property-placeholder.svg') : (src || '/property-placeholder.svg')} />;
}
