export namespace main {
	
	export class BundleFile {
	    path: string;
	    content: string;
	
	    static createFrom(source: any = {}) {
	        return new BundleFile(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.content = source["content"];
	    }
	}
	export class BundleSelection {
	    name: string;
	    files: BundleFile[];
	
	    static createFrom(source: any = {}) {
	        return new BundleSelection(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.files = this.convertValues(source["files"], BundleFile);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class Config {
	    elevenLabsApiKey: string;
	    elevenLabsVoiceId: string;
	    ignoredFiles: string;
	
	    static createFrom(source: any = {}) {
	        return new Config(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.elevenLabsApiKey = source["elevenLabsApiKey"];
	        this.elevenLabsVoiceId = source["elevenLabsVoiceId"];
	        this.ignoredFiles = source["ignoredFiles"];
	    }
	}
	export class SpeechAlignment {
	    characters: string[];
	    characterStartTimesSeconds: number[];
	    characterEndTimesSeconds: number[];
	
	    static createFrom(source: any = {}) {
	        return new SpeechAlignment(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.characters = source["characters"];
	        this.characterStartTimesSeconds = source["characterStartTimesSeconds"];
	        this.characterEndTimesSeconds = source["characterEndTimesSeconds"];
	    }
	}
	export class SpeechResult {
	    audioBase64: string;
	    alignment: SpeechAlignment;
	
	    static createFrom(source: any = {}) {
	        return new SpeechResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.audioBase64 = source["audioBase64"];
	        this.alignment = this.convertValues(source["alignment"], SpeechAlignment);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

