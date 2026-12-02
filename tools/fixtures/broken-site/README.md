# Deliberately broken site

Test input for `tools/site_audit.py`. Every one of the 17 checks must fail here:

    python3 tools/site_audit.py tools/fixtures/broken-site

If a check passes on this folder, the check is broken, not the site. Do not fix these files.
