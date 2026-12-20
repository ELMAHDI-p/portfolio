Elmahdi Laaliani | Portfolio and owner editor

Open the editor on this PC
--------------------------
1. Double-click "Start portfolio.cmd" in this folder. Keep its window open.
   If the local server is already running, go straight to step 2.
2. Open http://127.0.0.1:4177/admin and enter your password.
3. Pick a section. Edit the fields, then use Preview to see your draft on
   a desktop or phone layout. Save changes updates the local portfolio at
   http://127.0.0.1:4177/ . Refresh an open portfolio tab to see edits.
4. Use Sign out when you finish. Closing the server window stops the site.

Node.js 22.12 or later is required. The launcher installs the locked
dependencies on first use if necessary. You can also run npm.cmd ci and
npm.cmd start from this directory. The server listens on this PC only.

The current working folder has a private .env.admin file containing a
salted password verifier. The source ZIP contains no credentials. When
starting from an extracted ZIP, the launcher asks you to set a password.
Use npm.cmd run password to change it locally, then restart the server.
Keep .env.admin private. Never copy it to dist or commit it to Git.
Use a new, unique password before going live, especially if an earlier
one was shared in a chat. A password change invalidates existing sessions.

Editing
-------
* Projects lets you search, add, move and remove projects. A project needs
  at least one category, gallery photo and story paragraph. Its first
  photo supplies the cover unless you set a separate one. In project
  paragraphs, pairs of ** mark bold text. Use commas to separate tools.
* Experience lets you link each position to a project. Removing a project
  clears any matching links. Removing the teaching bench or PowerWorld
  project removes its built-in simulator from the page as well.
* Edit the biography, education, skills, languages, certifications and
  contact details in their sections. Updating the email changes all the
  email buttons and copy controls. Check other prose such as the footer,
  browser title and image descriptions after changing your name.
* Navigation & page includes the search description and filter names.
  Lab demos contains simulation labels and experiment text. Simulation
  calculations, measured data, the logo design and layout remain in code.
* Image fields accept JPG, PNG or WebP files up to 3 MB, existing paths
  in assets/ or https:// links. Select public images only. An upload gets
  a public URL immediately. Discarding a draft or removing an image from
  a page does not erase the uploaded file or any copies in browser caches.
* Use Save changes or Ctrl+S to save all sections. Discard reverts all
  unsaved changes. You can sign in again if the session expires while
  editing. If another tab saved a newer version, copy any changes you need
  before reloading. A stale tab cannot overwrite the newer save.

Backups and transferring edits
------------------------------
After saving, choose Backups, then Download backup. The JSON file contains
the saved text, links and referenced uploads. Bundled assets stay in the
project folder. A backup contains no sign-in credentials. Only restore
files you trust. On the receiving site open /admin, then Backups and
Choose backup. Review the draft in Preview and save it to make it visible.
Local and hosted edits are independent. Transfer them using a backup.
Keep the same version of the project when moving backups between sites.

Netlify setup
-------------
1. Deploy the full project using a connected Git repository with this
   folder as its base, or use the Netlify CLI with the full project.
   Keep the source private. Deploying only dist omits the editor and
   server. Opening dist/index.html directly shows the static original.
2. Before the production deploy, open the site's Project configuration,
   then Environment variables. Choose Add a variable and Import from
   a .env file. Paste the single line from your private .env.admin or
   set PORTFOLIO_PASSWORD_HASH to the value after the equals sign.
   Include the Functions scope and use the production context. Do not
   enter a plaintext password here. Redeploy after changing this setting.
3. netlify.toml sets the build command to npm run build, publishes dist
   and bundles netlify/functions/portfolio.mjs and its private templates.
   Node 22.12 or newer is required at build time and in the function.
4. Visit https://your-site.example/admin directly over HTTPS. The home
   page has no link to it. Anyone entering the address can see the login
   form. The server verifies access to the editor, settings, previews,
   uploads and saving. No password configured means no sign-in.
5. Import a local backup if you made edits on this PC. On the hosted site,
   Save changes updates the public portfolio immediately. The function
   uses a site-wide Netlify Blobs store called portfolio-v1. Each site has
   its own data. The local version uses .portfolio-data instead.
6. To rotate the hosted password, make a new verifier with npm.cmd run
   password, update the environment variable and redeploy. Avoid sharing
   passwords, verifiers, private site storage or session data.

Netlify references
https://docs.netlify.com/build/environment-variables/get-started/
https://docs.netlify.com/build/functions/environment-variables/
https://docs.netlify.com/build/data-and-storage/netlify-blobs/

Checks
------
npm.cmd run build checks the HTML and scripts. npm.cmd test runs the
server tests, including a temporary Netlify Blobs emulator. The tests
use separate stores and disposable credentials.

The public site includes project filters, keyboard and swipe galleries,
a motion toggle, the #demo AC waveform simulator and the #powerflow load
slider. Email me opens a mail app chooser and a copy option. The site
does not send mail. Manrope's license is in dist/assets/manrope-LICENSE.txt.
