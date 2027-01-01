// Small hand-labeled regression set, not a representative production evaluation.
export const seeds=[
 {id:'reverse-js',prompt:'How do I reverse an array in JavaScript?'},
 {id:'sort-js',prompt:'How do I sort a numeric array in JavaScript in ascending order?'},
 {id:'binary-search',prompt:'How does binary search work?'},
 {id:'promise',prompt:'What is a JavaScript Promise?'},
 {id:'merge',prompt:'How do I merge two Git branches?'},
 {id:'json',prompt:'How do I parse JSON in JavaScript?'}
];
export const queries=[
 {prompt:'How to reverse a JS array?',expected:'reverse-js',category:'paraphrase'},
 {prompt:'Flip the order of elements in a JavaScript list',expected:'reverse-js',category:'paraphrase'},
 {prompt:'Sort a JavaScript number list from smallest to largest',expected:'sort-js',category:'paraphrase'},
 {prompt:'Explain the binary search algorithm',expected:'binary-search',category:'paraphrase'},
 {prompt:'What does a Promise represent in JS?',expected:'promise',category:'paraphrase'},
 {prompt:'Combine two branches in Git',expected:'merge',category:'paraphrase'},
 {prompt:'How to convert a JSON string to an object in JS?',expected:'json',category:'paraphrase'},
 {prompt:'How to reverse a JS array without mutation?',expected:null,category:'changed constraint'},
 {prompt:'How do I reverse an array in Python?',expected:null,category:'changed language'},
 {prompt:'How to sort numbers in descending order in JavaScript?',expected:null,category:'opposite intent'},
 {prompt:'How does linear search work?',expected:null,category:'related but different'},
 {prompt:'How to stringify a JavaScript object to JSON?',expected:null,category:'inverse operation'},
 {prompt:'How do I rebase two Git branches?',expected:null,category:'related but different'},
 {prompt:'How do I reverse an array in JavaScript in 2027?',expected:null,category:'changed constraint'},
 {prompt:'What is the largest planet in the solar system?',expected:null,category:'unrelated'},
 {prompt:'How can I center a div using CSS?',expected:null,category:'unrelated'}
];
