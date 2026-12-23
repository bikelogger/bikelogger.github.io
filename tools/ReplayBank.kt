package com.example.bikelogger
import kotlin.math.*

// Adapter only. Compile alongside the four original Android estimator classes.
// Times are shifted together so the first cached fix can precede the first IMU.
// Reconstruct the phone-up quaternion without yaw from the Web observation.
fun main(){
    val a=BikeLoggerAdaptiveGravity(accWindowAverage50ms=true,robustGpsAxisSign=true,gyroGpsGravityFusion=true,t04GyroStabilizedMean=true)
    val b=BikeLoggerAdaptiveGravity(accWindowAverage50ms=false)
    val d=BikeLoggerAdaptiveGravity(accWindowAverage50ms=true,robustGpsAxisSign=true,gyroGpsGravityFusion=true)
    val all=listOf(a,b,d)
    val f=BikeLoggerT04Fusion()
    val r=BikeLoggerRideAxisLearner()
    fun engine(g:BikeLoggerAdaptiveGravity)=g.bankEstimate().let{BikeLoggerT04Fusion.Engine(it.bankDeg,it.axisMode,it.axisConfidence,it.calibrated,it.gpsFresh)}
    fun ride()=r.snapshot(a.estimatedGravityPhone()).let{if(it.verified)BikeLoggerT04Fusion.Engine(it.bankDeg,"AXIS_AUTO",it.confidence,true,a.bankEstimate().gpsFresh) else null}
    System.out.bufferedWriter().use{out->
        System.`in`.bufferedReader().forEachLine{line->
            val e=line.split(',')
            val t=((e[1].toDouble()+60)*1e9).roundToLong()
            val x=e[2].toDouble();val y=e[3].toDouble();val z=e[4].toDouble()
            when(e[0]){
                "I"->{all.forEach{it.initializeProvisionalZero(x.toFloat(),y.toFloat(),z.toFloat(),1.0,0.0)};r.onZero(x,y,z)}
                "Z"->{all.forEach{it.setBankZero(x,y,z,1.0,0.0)};f.resetBias();r.onZero(x,y,z)}
                "O"->{
                    val w=sqrt(max(0.0,(1+z)/2))
                    if(w>0.00001){
                        val u=(y/2/w).toFloat();val v=(-x/2/w).toFloat()
                        all.forEach{it.onGameRotation(t,u,v,0f,w.toFloat())}
                        f.onGameRotation(t,u,v,0f,w.toFloat());r.onGameRotation(t,u,v,0f,w.toFloat())
                        }}
                        "G"->{
                            val h=z.takeIf{it.isFinite()}
                            all.forEach{it.onGps(t,(x/3.6).toFloat(),y.toFloat(),h?.toFloat(),h!=null)}
                            r.onGps(t,x,y,h,x.isFinite(),h!=null,a.estimatedGravityPhone())
                            f.onGps(t,x,y,h,x.isFinite(),h!=null,engine(a),engine(b),ride())
                        }
                        "M"->{
                            val u=Math.toRadians(e[5].toDouble()).toFloat();val v=Math.toRadians(e[6].toDouble()).toFloat();val w=Math.toRadians(e[7].toDouble()).toFloat()
                            all.forEach{it.onGyro(t,u,v,w)}
                            f.onGyro(t,u,v,w);r.onGyro(t,u,v,w)
                            all.forEach{it.onAccelerometer(t,x.toFloat(),y.toFloat(),z.toFloat())}
                            val p=f.estimate(t,engine(a),engine(b),engine(d),ride())
                            out.write("${e[1]},${-p.bankDeg},${p.source},${if(p.sourceVerified)1 else 0},${-engine(a).bankDeg},${p.confidence},${-engine(b).bankDeg},${engine(b).confidence},${b.estimatedGravityPhone()!!.joinToString(",")},${engine(b).axisMode}\n")
                        }
                    }
                }
            }
        }
