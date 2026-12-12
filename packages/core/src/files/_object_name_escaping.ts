// abapGit escapes some characters of object names in filenames, see zcl_abapgit_filename_logic=>name_escape,
// "#" is escaped first and then "%" is escaped, so a "#" in an object name ends up as "%2523"
const ESCAPED: {[escaped: string]: string} = {
  "%2523": "#",
  "%25": "%",
  "%2e": ".",
  "%3c": "<",
  "%3d": "=",
  "%3e": ">",
  "%3f": "?",
};

/** decodes the characters escaped by abapGit, decoded in a single pass so an escaped "%" is not decoded again */
export function unescapeObjectName(name: string): string {
  return name.replace(/%(2523|25|2e|3c|3d|3e|3f)/gi, (match) => ESCAPED[match.toLowerCase()]);
}

/** the name part of the filename abapGit uses for an object, without the "#" for namespaces */
export function escapeObjectName(name: string): string {
  return name.replace(/[#%.<=>?]/g, (c) => c === "#" ? "%2523" : "%" + c.charCodeAt(0).toString(16)).toLowerCase();
}
