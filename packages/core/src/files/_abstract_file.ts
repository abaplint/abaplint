import {IFile} from "./_ifile";
import {unescapeObjectName} from "./_object_name_escaping";

export abstract class AbstractFile implements IFile {
  private readonly filename: string;

  public constructor(filename: string) {
    this.filename = filename;
  }

  public getFilename(): string {
    return this.filename;
  }

  private baseName(): string {
    let name = this.getFilename();

    let index = name.lastIndexOf("\\");
    if (index) {
      index = index + 1;
    }
    name = name.substring(index);

    index = name.lastIndexOf("/");
    if (index) {
      index = index + 1;
    }
    return name.substring(index);
  }

  public getObjectType(): string | undefined {
    const split = this.baseName().split(".");
    return split[1]?.toUpperCase();
  }

  public getObjectName(): string {
    const split = this.baseName().split(".");
// handle url escaped namespace, note that "%2523" is not matched
    split[0] = split[0].replace(/%23/g, "#");
// handle abapGit namespace
    split[0] = split[0].toUpperCase().replace(/#/g, "/");
// handle AFF namespace
    split[0] = split[0].replace("(", "/");
    split[0] = split[0].replace(")", "/");
// handle abapGit escaping of special characters, eg. "%3d" for "=", after the namespace handling as it can give "#"
    split[0] = unescapeObjectName(split[0]);
    return split[0];
  }

  public abstract getRaw(): string;
  public abstract getRawRows(): string[];
}
