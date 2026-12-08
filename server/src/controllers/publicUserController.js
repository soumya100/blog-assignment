const User = require('../models/User');
const Post = require('../models/Post');
const AuthorFollow = require('../models/AuthorFollow');
const { USER_STATUS } = require('../constants/roles');
const { successResponse } = require('../utils/apiResponse');
const { isAllowedAvatar } = require('../utils/publicUser');

const publicIdentity = user => ({
  _id: user._id, username: user.username,
  avatar: isAllowedAvatar(user.avatar) ? user.avatar : '',
});
const fail = (res, status, message) => res.status(status).json({ success: false, message });

async function suggestUsers(req,res,next) {
  try {
    res.set('Cache-Control','private, no-store');
    const q=req.query.q;
    if(typeof q!=='string'||!/^[A-Za-z0-9_]{2,30}$/.test(q))return fail(res,400,'Enter 2–30 username characters');
    // Indexed lexical prefix range, not a user-supplied regular expression.
    const users=await User.find({username:{$gte:q,$lt:q+'\uffff'},status:USER_STATUS.ACTIVE,_id:{$ne:req.user._id}})
      .select('_id username avatar').sort({username:1}).limit(8).maxTimeMS(2000).lean();
    return successResponse(res,200,'Matching users',users.map(publicIdentity));
  }catch(error){return next(error);}
}
async function getPublicProfile(req,res,next) {
  try {
    res.set('Cache-Control','private, no-store');
    const username=req.params.username;
    if(typeof username!=='string'||!/^[A-Za-z0-9_]{3,30}$/.test(username))return fail(res,404,'Profile not found');
    const user=await User.findOne({username:{$eq:username},status:USER_STATUS.ACTIVE}).select('_id username avatar bio createdAt').lean();
    if(!user)return fail(res,404,'Profile not found');
    const rawPage=req.query.page;
    if(rawPage!==undefined&&(typeof rawPage!=='string'||!/^[1-9][0-9]{0,3}$/.test(rawPage)))return fail(res,400,'Invalid page');
    const page=Number(rawPage||1),limit=12;
    const filter={author:{$eq:user._id},status:'published',isDeleted:false};
    const [articles,total,followers,following]=await Promise.all([
      Post.find(filter).select('_id title slug excerpt tags publishedAt createdAt').sort({publishedAt:-1,_id:-1}).skip((page-1)*limit).limit(limit).lean(),
      Post.countDocuments(filter),
      AuthorFollow.countDocuments({author:user._id}),
      AuthorFollow.countDocuments({follower:user._id}),
    ]);
    return successResponse(res,200,'Public profile',{user:{...publicIdentity(user),bio:user.bio||'',createdAt:user.createdAt},articles,stats:{articles:total,followers,following},pagination:{page,limit,totalPages:Math.ceil(total/limit)}});
  }catch(error){return next(error);}
}
module.exports={suggestUsers,getPublicProfile};
