DROP INDEX public.media_derivative_url;
CREATE UNIQUE INDEX media_derivative_version_url ON public.media_derivatives(version_id,url);